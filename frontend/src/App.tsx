import { CalendarDays, Edit3, Filter, Plus, RefreshCw, Save, SquareCheckBig, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import {
  createProject,
  createTask,
  deleteProject,
  deleteTask,
  getProjects,
  getTasks,
  getMailboxMessages,
  MailboxMessage,
  notifyProjectClient,
  notifyTaskClient,
  Project,
  ProjectPayload,
  syncMailbox,
  Task,
  TaskPayload,
  uploadProjectAttachment,
  uploadProjectLogo,
  uploadTaskAttachment,
  updateProject,
  updateTask
} from "./lib/api";
import { Button } from "./components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";

const emptyForm: ProjectPayload = {
  title: "",
  description: null,
  client_email: null,
  price: "",
  type: "web",
  status: "pendiente",
  start_date: "",
  end_date: ""
};

const emptyTaskForm: TaskPayload = {
  title: "",
  description: null,
  client_email: null,
  due_date: null,
  status: "pendiente"
};

const projectTypes = ["web", "mobile", "desktop", "api", "data", "design", "otros"];
const taskStatuses = ["pendiente", "en progreso", "completada"] as const;

function formatCurrency(value: string) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR"
  }).format(Number(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`));
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [form, setForm] = useState<ProjectPayload>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filterType, setFilterType] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskForm, setTaskForm] = useState<TaskPayload>(emptyTaskForm);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskAttachmentFiles, setTaskAttachmentFiles] = useState<File[]>([]);
  const [taskFilterStatus, setTaskFilterStatus] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [tasksLoading, setTasksLoading] = useState(true);
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [mailboxMessages, setMailboxMessages] = useState<MailboxMessage[]>([]);
  const [mailboxLoading, setMailboxLoading] = useState(true);
  const [mailboxSyncing, setMailboxSyncing] = useState(false);
  const [mailboxError, setMailboxError] = useState("");

  const total = useMemo(() => projects.reduce((sum, project) => sum + Number(project.price), 0), [projects]);

  async function loadProjects(type = filterType, query = projectQuery) {
    setLoading(true);
    setError("");
    try {
      setProjects(await getProjects({ type: type || undefined, q: query || undefined }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los proyectos");
    } finally {
      setLoading(false);
    }
  }

  async function loadTasks(status = taskFilterStatus, query = taskQuery) {
    setTasksLoading(true);
    setTaskError("");
    try {
      setTasks(await getTasks({ status: status || undefined, q: query || undefined }));
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "No se pudieron cargar las tareas");
    } finally {
      setTasksLoading(false);
    }
  }

  async function loadMailbox() {
    setMailboxLoading(true);
    setMailboxError("");
    try {
      setMailboxMessages(await getMailboxMessages());
    } catch (err) {
      setMailboxError(err instanceof Error ? err.message : "No se pudo cargar el buzon");
    } finally {
      setMailboxLoading(false);
    }
  }

  useEffect(() => {
    void loadProjects("");
    void loadTasks("");
    void loadMailbox();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        let project = await updateProject(editingId, form);
        if (logoFile) {
          project = await uploadProjectLogo(editingId, logoFile);
        }
        for (const file of attachmentFiles) {
          project = await uploadProjectAttachment(editingId, file);
        }
        await loadProjects();
      } else {
        const created = await createProject(form);
        if (logoFile) {
          await uploadProjectLogo(created.id, logoFile);
        }
        for (const file of attachmentFiles) {
          await uploadProjectAttachment(created.id, file);
        }
        setFilterType("");
        setProjectQuery("");
        await loadProjects("", "");
      }
      setForm(emptyForm);
      setEditingId(null);
      setLogoFile(null);
      setAttachmentFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el proyecto");
    } finally {
      setSaving(false);
    }
  }

  async function handleTaskSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTaskSaving(true);
    setTaskError("");
    try {
      const payload = {
        ...taskForm,
        description: taskForm.description || null,
        due_date: taskForm.due_date || null
      };
      if (editingTaskId) {
        await updateTask(editingTaskId, payload);
        for (const file of taskAttachmentFiles) {
          await uploadTaskAttachment(editingTaskId, file);
        }
        await loadTasks();
      } else {
        const created = await createTask(payload);
        for (const file of taskAttachmentFiles) {
          await uploadTaskAttachment(created.id, file);
        }
        setTaskFilterStatus("");
        setTaskQuery("");
        await loadTasks("", "");
      }
      setTaskForm(emptyTaskForm);
      setEditingTaskId(null);
      setTaskAttachmentFiles([]);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "No se pudo guardar la tarea");
    } finally {
      setTaskSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setError("");
    try {
      await deleteProject(id);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el proyecto");
    }
  }

  async function handleTaskDelete(id: number) {
    setTaskError("");
    try {
      await deleteTask(id);
      await loadTasks();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "No se pudo eliminar la tarea");
    }
  }

  async function handleProjectNotify(id: number) {
    setError("");
    try {
      await notifyProjectClient(id);
      await loadMailbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el correo");
    }
  }

  async function handleTaskNotify(id: number) {
    setTaskError("");
    try {
      await notifyTaskClient(id);
      await loadMailbox();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "No se pudo enviar el correo");
    }
  }

  async function handleMailboxSync() {
    setMailboxSyncing(true);
    setMailboxError("");
    try {
      await syncMailbox();
      await loadMailbox();
    } catch (err) {
      setMailboxError(err instanceof Error ? err.message : "No se pudo sincronizar el buzon");
    } finally {
      setMailboxSyncing(false);
    }
  }

  function startEditing(project: Project) {
    setEditingId(project.id);
    setForm({
      title: project.title,
      description: project.description,
      client_email: project.client_email,
      price: project.price,
      type: project.type,
      status: project.status,
      start_date: project.start_date,
      end_date: project.end_date
    });
    setLogoFile(null);
    setAttachmentFiles([]);
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(emptyForm);
  }

  function startEditingTask(task: Task) {
    setEditingTaskId(task.id);
    setTaskForm({
      title: task.title,
      description: task.description,
      client_email: task.client_email,
      due_date: task.due_date,
      status: task.status
    });
    setTaskAttachmentFiles([]);
  }

  function cancelTaskEditing() {
    setEditingTaskId(null);
    setTaskForm(emptyTaskForm);
    setTaskAttachmentFiles([]);
  }

  return (
    <main className="min-h-screen pb-10">
      <section className="border-b border-primary/10 bg-gradient-to-r from-white/80 via-secondary/35 to-accent/35 backdrop-blur-sm">
        <div className="container flex flex-col gap-5 py-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-primary/80">Bienvenido al</p>
            <h1 className="text-3xl font-semibold tracking-normal md:text-4xl">Gestor de proyectos</h1>
            <p className="mt-3 max-w-xl text-muted-foreground">
              Donde puedes gestionar tus proyectos online.
            </p>
          </div>
          <div className="grid grid-cols-[minmax(120px,0.8fr)_minmax(180px,1.2fr)] gap-3 text-sm md:w-[26rem]">
            <div className="rounded-xl border bg-gradient-to-br from-white to-secondary/70 p-4 shadow-sm">
              <p className="text-muted-foreground">Proyectos</p>
              <p className="mt-1 text-2xl font-semibold">{projects.length}</p>
            </div>
            <div className="min-w-0 rounded-xl border bg-gradient-to-br from-white to-accent/70 p-4 shadow-sm">
              <p className="text-muted-foreground">Total</p>
              <p className="mt-1 truncate text-[clamp(1.35rem,2.4vw,2rem)] font-semibold leading-tight">
                {formatCurrency(String(total))}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="container grid gap-6 py-8 lg:grid-cols-[380px_1fr]">
        <Card className="overflow-hidden border-white/70 bg-white/88 shadow-[0_12px_30px_rgba(70,95,85,0.08)] backdrop-blur-sm">
          <div className="h-1.5 bg-gradient-to-r from-primary/70 via-primary/35 to-accent/80" />
          <CardHeader className="bg-gradient-to-b from-secondary/35 to-transparent">
            <CardTitle>{editingId ? "Editar proyecto" : "Nuevo proyecto"}</CardTitle>
            <CardDescription>Los campos de fecha validan que el cierre no quede antes del inicio.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="title">Titulo</Label>
                <Input
                  id="title"
                  required
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="Nombre del proyecto?"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="project_description">Descripcion</Label>
                <textarea
                  id="project_description"
                  className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={form.description ?? ""}
                  onChange={(event) => setForm({ ...form, description: event.target.value || null })}
                  placeholder="Opcional"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="price">Precio</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                      EUR
                    </span>
                    <Input
                      id="price"
                      min="0"
                      step="0.01"
                      required
                      type="number"
                      value={form.price}
                      onChange={(event) => setForm({ ...form, price: event.target.value })}
                      placeholder="1200.00"
                      className="pl-12"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo</Label>
                  <select
                    id="type"
                    className="flex h-10 w-full rounded-md border border-input bg-background/90 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={form.type}
                    onChange={(event) => setForm({ ...form, type: event.target.value })}
                  >
                    {projectTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="project_status">Estado</Label>
                  <select
                    id="project_status"
                    className="flex h-10 w-full rounded-md border border-input bg-background/90 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value as ProjectPayload["status"] })}
                  >
                    {taskStatuses.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                {form.status === "completada" && (
                  <div className="space-y-2">
                    <Label htmlFor="project_client_email">email_cliente</Label>
                    <Input
                      id="project_client_email"
                      type="email"
                      value={form.client_email ?? ""}
                      onChange={(event) => setForm({ ...form, client_email: event.target.value || null })}
                      placeholder="cliente@email.com"
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="project_logo">Logo</Label>
                  <Input
                    id="project_logo"
                    type="file"
                    accept="image/*"
                    onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="project_attachments">Adjuntos</Label>
                  <Input
                    id="project_attachments"
                    type="file"
                    multiple
                    onChange={(event) => setAttachmentFiles(Array.from(event.target.files ?? []))}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="start_date">Inicio</Label>
                  <Input
                    id="start_date"
                    required
                    type="date"
                    value={form.start_date}
                    onChange={(event) => setForm({ ...form, start_date: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end_date">Fin</Label>
                  <Input
                    id="end_date"
                    required
                    type="date"
                    value={form.end_date}
                    onChange={(event) => setForm({ ...form, end_date: event.target.value })}
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Button className="flex-1" disabled={saving}>
                  {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {saving ? "Guardando..." : editingId ? "Guardar" : "Crear"}
                </Button>
                {editingId && (
                  <Button type="button" variant="outline" size="icon" onClick={cancelEditing} aria-label="Cancelar edicion">
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border bg-gradient-to-r from-white/90 via-secondary/35 to-accent/35 p-4 shadow-sm backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Filter className="h-4 w-4 text-primary" />
              <span>Filtrar por tipo</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={projectQuery}
                onChange={(event) => {
                  setProjectQuery(event.target.value);
                  void loadProjects(filterType, event.target.value);
                }}
                placeholder="Buscar por titulo o descripcion"
                className="sm:w-72"
              />
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={filterType}
                onChange={(event) => {
                  setFilterType(event.target.value);
                  void loadProjects(event.target.value, projectQuery);
                }}
              >
                <option value="">Todos</option>
                {projectTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <Button type="button" variant="outline" size="icon" onClick={() => void loadProjects(filterType, projectQuery)} aria-label="Actualizar">
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

          <div className="overflow-hidden rounded-xl border bg-white/92 shadow-md shadow-primary/5">
            <div className="grid grid-cols-[1.35fr_0.8fr_0.7fr_0.8fr_1.1fr_148px] gap-4 border-b bg-gradient-to-r from-secondary/70 to-accent/60 px-4 py-3 text-sm font-medium text-muted-foreground max-lg:hidden">
              <span>Proyecto</span>
              <span>Tipo</span>
              <span>Estado</span>
              <span>Precio</span>
              <span>Fechas</span>
              <span className="text-right">Acciones</span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Cargando proyectos...</div>
            ) : projects.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No hay proyectos registrados.</div>
            ) : (
              <div className="divide-y">
                {projects.map((project) => (
                  <article
                    key={project.id}
                    className="grid gap-4 bg-white/55 p-4 transition-colors hover:bg-secondary/25 lg:grid-cols-[1.35fr_0.8fr_0.7fr_0.8fr_1.1fr_148px] lg:items-center"
                  >
                    <div>
                      <h2 className="font-medium">{project.title}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">{project.description || "Sin descripcion"}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {project.logo_filename && (
                          <a href={`/api/projects/${project.id}/logo`} target="_blank" rel="noreferrer">
                            <img
                              src={`/api/projects/${project.id}/logo`}
                              alt={project.logo_filename}
                              className="h-12 w-12 rounded-md border object-cover"
                            />
                          </a>
                        )}
                        {project.attachments.map((attachment) => (
                          <a
                            key={attachment.id}
                            href={`/api/projects/${project.id}/attachments/${attachment.id}`}
                            className="inline-flex items-center rounded-md border border-input px-2.5 py-1 text-xs text-muted-foreground"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {attachment.filename}
                          </a>
                        ))}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">Actualizado {formatDate(project.updated_at.slice(0, 10))}</p>
                    </div>
                    <span className="w-fit rounded-full bg-accent/90 px-3 py-1 text-sm font-medium text-accent-foreground shadow-sm">{project.type}</span>
                    <span className="w-fit rounded-full bg-secondary/90 px-3 py-1 text-sm font-medium text-secondary-foreground shadow-sm">{project.status}</span>
                    <p className="font-semibold">{formatCurrency(project.price)}</p>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CalendarDays className="h-4 w-4" />
                      <span>
                        {formatDate(project.start_date)} - {formatDate(project.end_date)}
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      {project.status === "completada" && project.client_email && (
                        <Button type="button" variant="secondary" onClick={() => void handleProjectNotify(project.id)}>
                          Avisar
                        </Button>
                      )}
                      <Button type="button" variant="outline" size="icon" onClick={() => startEditing(project)} aria-label="Editar">
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="destructive" size="icon" onClick={() => void handleDelete(project.id)} aria-label="Eliminar">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container border-t-2 border-black/80 py-8">
        <div className="mb-6 max-w-2xl">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-primary/80">Tareas</p>
          <h2 className="text-2xl font-semibold tracking-normal md:text-3xl">Seguimiento diario</h2>
          <p className="mt-3 text-muted-foreground">Controla lo pendiente, lo que esta en marcha y lo que ya se completo.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <Card className="overflow-hidden border-white/70 bg-white/88 shadow-[0_12px_30px_rgba(70,95,85,0.08)] backdrop-blur-sm">
            <div className="h-1.5 bg-gradient-to-r from-accent/90 via-primary/35 to-primary/65" />
            <CardHeader className="bg-gradient-to-b from-accent/20 to-transparent">
              <CardTitle>{editingTaskId ? "Editar tarea" : "Nueva tarea"}</CardTitle>
              <CardDescription>La descripcion y la fecha limite son opcionales.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={handleTaskSubmit}>
                <div className="space-y-2">
                  <Label htmlFor="task_title">Titulo</Label>
                  <Input
                    id="task_title"
                    required
                    value={taskForm.title}
                    onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                    placeholder="Nueva tarea"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="task_description">Descripcion</Label>
                  <textarea
                    id="task_description"
                    className="flex min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={taskForm.description ?? ""}
                    onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value || null })}
                    placeholder="Opcional"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="task_due_date">Fecha limite</Label>
                    <Input
                      id="task_due_date"
                      type="text"
                      inputMode="numeric"
                      value={taskForm.due_date ?? ""}
                      onChange={(event) => setTaskForm({ ...taskForm, due_date: event.target.value || null })}
                      placeholder="Opcional"
                      onFocus={(event) => {
                        event.currentTarget.type = "date";
                      }}
                      onBlur={(event) => {
                        if (!event.currentTarget.value) {
                          event.currentTarget.type = "text";
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="task_status">Estado</Label>
                    <select
                      id="task_status"
                      className="flex h-10 w-full rounded-md border border-input bg-background/90 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={taskForm.status}
                      onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value as TaskPayload["status"] })}
                    >
                      {taskStatuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {taskForm.status === "completada" && (
                  <div className="space-y-2">
                    <Label htmlFor="task_client_email">email_cliente</Label>
                    <Input
                      id="task_client_email"
                      type="email"
                      value={taskForm.client_email ?? ""}
                      onChange={(event) => setTaskForm({ ...taskForm, client_email: event.target.value || null })}
                      placeholder="cliente@email.com"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="task_attachments">Archivos</Label>
                  <Input
                    id="task_attachments"
                    type="file"
                    multiple
                    onChange={(event) => setTaskAttachmentFiles(Array.from(event.target.files ?? []))}
                  />
                </div>

                <div className="flex gap-2">
                  <Button className="flex-1" disabled={taskSaving}>
                    {editingTaskId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {taskSaving ? "Guardando..." : editingTaskId ? "Guardar" : "Crear"}
                  </Button>
                  {editingTaskId && (
                    <Button type="button" variant="outline" size="icon" onClick={cancelTaskEditing} aria-label="Cancelar edicion tarea">
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border bg-gradient-to-r from-white/90 via-secondary/35 to-accent/35 p-4 shadow-sm backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                <SquareCheckBig className="h-4 w-4 text-primary" />
                <span>Filtrar por estado</span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={taskQuery}
                  onChange={(event) => {
                    setTaskQuery(event.target.value);
                    void loadTasks(taskFilterStatus, event.target.value);
                  }}
                  placeholder="Buscar por titulo o descripcion"
                  className="sm:w-72"
                />
                <select
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={taskFilterStatus}
                  onChange={(event) => {
                    setTaskFilterStatus(event.target.value);
                    void loadTasks(event.target.value, taskQuery);
                  }}
                >
                  <option value="">Todos</option>
                  {taskStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <Button type="button" variant="outline" size="icon" onClick={() => void loadTasks(taskFilterStatus, taskQuery)} aria-label="Actualizar tareas">
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {taskError && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{taskError}</div>}

            <div className="overflow-hidden rounded-xl border bg-white/92 shadow-md shadow-primary/5">
              <div className="grid grid-cols-[1.1fr_1.35fr_0.8fr_0.9fr_148px] gap-4 border-b bg-gradient-to-r from-secondary/70 to-accent/60 px-4 py-3 text-sm font-medium text-muted-foreground max-lg:hidden">
                <span>Titulo</span>
                <span>Descripcion</span>
                <span>Estado</span>
                <span>Fecha limite</span>
                <span className="text-right">Acciones</span>
              </div>

              {tasksLoading ? (
                <div className="p-8 text-center text-sm text-muted-foreground">Cargando tareas...</div>
              ) : tasks.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">No hay tareas registradas.</div>
              ) : (
                <div className="divide-y">
                  {tasks.map((task) => (
                    <article key={task.id} className="grid gap-4 bg-white/55 p-4 transition-colors hover:bg-secondary/25 lg:grid-cols-[1.1fr_1.35fr_0.8fr_0.9fr_148px] lg:items-center">
                      <div>
                        <h3 className="font-medium">{task.title}</h3>
                        {task.attachments.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {task.attachments.map((attachment) => (
                              <a
                                key={attachment.id}
                                href={`/api/tasks/${task.id}/attachments/${attachment.id}`}
                                className="inline-flex items-center rounded-md border border-input px-2.5 py-1 text-xs text-muted-foreground"
                                target="_blank"
                                rel="noreferrer"
                              >
                                {attachment.filename}
                              </a>
                            ))}
                          </div>
                        )}
                        <p className="mt-1 text-sm text-muted-foreground">Actualizado {formatDate(task.updated_at.slice(0, 10))}</p>
                      </div>
                      <p className="text-sm text-muted-foreground">{task.description || "Sin descripcion"}</p>
                      <span className="w-fit rounded-full bg-accent/90 px-3 py-1 text-sm font-medium text-accent-foreground shadow-sm">{task.status}</span>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <CalendarDays className="h-4 w-4" />
                        <span>{task.due_date ? formatDate(task.due_date) : "Sin fecha"}</span>
                      </div>
                      <div className="flex justify-end gap-2">
                        {task.status === "completada" && task.client_email && (
                          <Button type="button" variant="secondary" onClick={() => void handleTaskNotify(task.id)}>
                            Avisar
                          </Button>
                        )}
                        <Button type="button" variant="outline" size="icon" onClick={() => startEditingTask(task)} aria-label="Editar tarea">
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="destructive" size="icon" onClick={() => void handleTaskDelete(task.id)} aria-label="Eliminar tarea">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="container border-t border-primary/15 py-8">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-primary/80">Buzon</p>
            <h2 className="text-2xl font-semibold tracking-normal">Mensajes recibidos</h2>
          </div>
          <Button type="button" onClick={() => void handleMailboxSync()} disabled={mailboxSyncing}>
            {mailboxSyncing ? "Sincronizando..." : "Sincronizar"}
          </Button>
        </div>

        {mailboxError && <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{mailboxError}</div>}

        <div className="overflow-hidden rounded-xl border bg-white/92 shadow-md shadow-primary/5">
          <div className="grid grid-cols-[1.2fr_1fr_0.8fr] gap-4 border-b bg-gradient-to-r from-secondary/70 to-accent/60 px-4 py-3 text-sm font-medium text-muted-foreground max-lg:hidden">
            <span>Remitente</span>
            <span>Asunto</span>
            <span>Fecha</span>
          </div>

          {mailboxLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Cargando buzon...</div>
          ) : mailboxMessages.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No hay correos guardados.</div>
          ) : (
            <div className="divide-y">
              {mailboxMessages.map((message) => (
                <article key={message.id} className="grid gap-3 bg-white/55 p-4 transition-colors hover:bg-secondary/25 lg:grid-cols-[1.2fr_1fr_0.8fr] lg:items-start">
                  <div>
                    <p className="font-medium">{message.sender || "Sin remitente"}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{message.snippet || "Sin contenido visible"}</p>
                  </div>
                  <p className="font-medium text-foreground/85">{message.subject || "Sin asunto"}</p>
                  <p className="text-sm text-muted-foreground">{message.received_at ? formatDate(message.received_at.slice(0, 10)) : "Sin fecha"}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
