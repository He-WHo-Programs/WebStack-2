import { CalendarDays, Cloud, Edit3, Filter, HardDrive, Plus, RefreshCw, Save, SquareCheckBig, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import {
  createProject,
  createTask,
  disconnectDrive,
  getDriveConnectUrl,
  DriveConnectionStatus,
  DriveItem,
  DriveUploadResult,
  deleteProject,
  deleteTask,
  getDriveStatus,
  getProjects,
  getTasks,
  getMailboxMessages,
  importProjectAttachmentFromDrive,
  importProjectLogoFromDrive,
  importTaskAttachmentFromDrive,
  listDriveItems,
  MailboxMessage,
  notifyProjectClient,
  notifyTaskClient,
  Project,
  ProjectPayload,
  syncMailbox,
  Task,
  TaskPayload,
  uploadLocalFileToDrive,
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
  calendar_event_id: null,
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
type UploadSource = "local" | "drive";

function formatCurrency(value: string) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR"
  }).format(Number(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`));
}

type DrivePickerProps = {
  multiple?: boolean;
  selectedItems: DriveItem[];
  onSelectionChange: (items: DriveItem[]) => void;
};

function normalizeDrivePath(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "/";
  }
  const segments = trimmed.split("/").filter(Boolean);
  return segments.length ? `/${segments.join("/")}` : "/";
}

function joinDrivePath(basePath: string, segment: string) {
  const normalizedBase = normalizeDrivePath(basePath);
  return normalizedBase === "/" ? `/${segment}` : `${normalizedBase}/${segment}`;
}

function parentDrivePath(currentPath: string) {
  const segments = normalizeDrivePath(currentPath).split("/").filter(Boolean);
  if (segments.length <= 1) {
    return "/";
  }
  return `/${segments.slice(0, -1).join("/")}`;
}

function DrivePicker({ multiple = false, selectedItems, onSelectionChange }: DrivePickerProps) {
  const [path, setPath] = useState("/");
  const [items, setItems] = useState<DriveItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadPath(nextPath = path) {
    setLoading(true);
    setError("");
    try {
      const normalizedPath = normalizeDrivePath(nextPath);
      setPath(normalizedPath);
      setItems(await listDriveItems(normalizedPath));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar Google Drive");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPath("/");
  }, []);

  function toggleItem(item: DriveItem) {
    if (item.kind === "folder") {
      void loadPath(joinDrivePath(path, item.name));
      return;
    }

    if (!multiple) {
      onSelectionChange([item]);
      return;
    }

    const exists = selectedItems.some((selected) => selected.id === item.id);
    if (exists) {
      onSelectionChange(selectedItems.filter((selected) => selected.id !== item.id));
    } else {
      onSelectionChange([...selectedItems, item]);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-dashed border-primary/25 bg-secondary/10 p-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={path} onChange={(event) => setPath(event.target.value)} placeholder="/Clientes/2026" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button type="button" variant="outline" onClick={() => void loadPath(path)} disabled={loading}>
            {loading ? "Buscando..." : "Ver Drive"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void loadPath(parentDrivePath(path))} disabled={loading || path === "/"}>
            Subir nivel
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Ruta actual: <span className="font-medium text-foreground/80">{path}</span>
      </p>

      {selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedItems.map((item) => (
            <span key={item.id} className="rounded-full bg-accent/80 px-3 py-1 text-xs font-medium text-accent-foreground">
              {item.name}
            </span>
          ))}
        </div>
      )}

      {error && <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>}

      {items.length > 0 ? (
        <div className="max-h-52 space-y-2 overflow-auto rounded-md border bg-white/80 p-2">
          {items.map((item) => {
            const selected = selectedItems.some((selectedItem) => selectedItem.id === item.id);
            const isFolder = item.kind === "folder";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleItem(item)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  isFolder
                    ? "bg-secondary/35 hover:bg-secondary/60"
                    : selected
                      ? "bg-primary text-primary-foreground"
                      : "bg-white hover:bg-accent/35"
                }`}
              >
                <span className="truncate">{item.name}</span>
                <span className="ml-3 shrink-0 text-xs uppercase">{isFolder ? "carpeta" : "archivo"}</span>
              </button>
            );
          })}
        </div>
      ) : (
        !loading && <div className="rounded-md border bg-white/70 px-3 py-4 text-sm text-muted-foreground">No hay elementos en esta ruta.</div>
      )}
    </div>
  );
}

type UploadSourceFieldProps = {
  id: string;
  label: string;
  source: UploadSource;
  onSourceChange: (source: UploadSource) => void;
  localInput: React.ReactNode;
  drivePicker: React.ReactNode;
};

function UploadSourceField({ id, label, source, onSourceChange, localInput, drivePicker }: UploadSourceFieldProps) {
  return (
    <div className="space-y-3 rounded-xl border border-primary/10 bg-gradient-to-b from-white to-secondary/10 p-4">
      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={source === "local" ? "default" : "outline"} onClick={() => onSourceChange("local")}>
            <HardDrive className="h-4 w-4" />
            Este equipo
          </Button>
          <Button type="button" variant={source === "drive" ? "default" : "outline"} onClick={() => onSourceChange("drive")}>
            <Cloud className="h-4 w-4" />
            Google Drive
          </Button>
        </div>
      </div>

      {source === "local" ? localInput : drivePicker}
    </div>
  );
}

function DriveConnectionPrompt({ message }: { message: string }) {
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");

  async function handleConnectDrive() {
    setConnecting(true);
    setConnectError("");
    try {
      const { url } = await getDriveConnectUrl();
      window.location.assign(url);
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "No se pudo iniciar la conexion con Google Drive");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="flex min-h-44 flex-col justify-between rounded-xl border border-dashed border-primary/25 bg-gradient-to-b from-white via-secondary/5 to-accent/10 p-4">
      <div className="space-y-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Cloud className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">Google Drive no esta conectado</p>
          <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
        </div>
      </div>
      {connectError && (
        <div className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {connectError}
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        className="mt-4 w-full justify-center border-primary/20 bg-white/80"
        onClick={() => void handleConnectDrive()}
        disabled={connecting}
      >
        <Cloud className="h-4 w-4" />
        {connecting ? "Preparando conexion..." : "Conectar Google Drive"}
      </Button>
    </div>
  );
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
  const [projectLogoSource, setProjectLogoSource] = useState<UploadSource>("local");
  const [projectAttachmentSource, setProjectAttachmentSource] = useState<UploadSource>("local");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
  const [driveLogoItems, setDriveLogoItems] = useState<DriveItem[]>([]);
  const [driveAttachmentItems, setDriveAttachmentItems] = useState<DriveItem[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskForm, setTaskForm] = useState<TaskPayload>(emptyTaskForm);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskAttachmentSource, setTaskAttachmentSource] = useState<UploadSource>("local");
  const [taskAttachmentFiles, setTaskAttachmentFiles] = useState<File[]>([]);
  const [taskDriveAttachmentItems, setTaskDriveAttachmentItems] = useState<DriveItem[]>([]);
  const [taskFilterStatus, setTaskFilterStatus] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [tasksLoading, setTasksLoading] = useState(true);
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [mailboxMessages, setMailboxMessages] = useState<MailboxMessage[]>([]);
  const [mailboxLoading, setMailboxLoading] = useState(true);
  const [mailboxSyncing, setMailboxSyncing] = useState(false);
  const [mailboxError, setMailboxError] = useState("");
  const [driveStatus, setDriveStatus] = useState<DriveConnectionStatus>({ connected: false, google_email: null, created_at: null });
  const [driveStatusLoading, setDriveStatusLoading] = useState(true);
  const [driveUploadPath, setDriveUploadPath] = useState("/");
  const [driveUploadFile, setDriveUploadFile] = useState<File | null>(null);
  const [driveUploadSaving, setDriveUploadSaving] = useState(false);
  const [driveUploadError, setDriveUploadError] = useState("");
  const [driveUploadResult, setDriveUploadResult] = useState<DriveUploadResult | null>(null);
  const [driveConnectLoading, setDriveConnectLoading] = useState(false);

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

  async function loadDriveStatus() {
    setDriveStatusLoading(true);
    try {
      setDriveStatus(await getDriveStatus());
    } catch {
      setDriveStatus({ connected: false, google_email: null, created_at: null });
    } finally {
      setDriveStatusLoading(false);
    }
  }

  useEffect(() => {
    void loadProjects("");
    void loadTasks("");
    void loadMailbox();
    void loadDriveStatus();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("drive_connected") === "1") {
      void loadDriveStatus();
      params.delete("drive_connected");
      params.delete("client_id");
      const next = params.toString();
      const target = `${window.location.pathname}${next ? `?${next}` : ""}`;
      window.history.replaceState({}, "", target);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        let project = await updateProject(editingId, form);
        if (projectLogoSource === "local" && logoFile) {
          project = await uploadProjectLogo(editingId, logoFile);
        }
        if (projectLogoSource === "drive" && driveLogoItems[0]) {
          project = await importProjectLogoFromDrive(editingId, driveLogoItems[0].id);
        }
        if (projectAttachmentSource === "local") {
          for (const file of attachmentFiles) {
            project = await uploadProjectAttachment(editingId, file);
          }
        } else {
          for (const item of driveAttachmentItems) {
            project = await importProjectAttachmentFromDrive(editingId, item.id);
          }
        }
        await loadProjects();
      } else {
        const created = await createProject(form);
        if (projectLogoSource === "local" && logoFile) {
          await uploadProjectLogo(created.id, logoFile);
        }
        if (projectLogoSource === "drive" && driveLogoItems[0]) {
          await importProjectLogoFromDrive(created.id, driveLogoItems[0].id);
        }
        if (projectAttachmentSource === "local") {
          for (const file of attachmentFiles) {
            await uploadProjectAttachment(created.id, file);
          }
        } else {
          for (const item of driveAttachmentItems) {
            await importProjectAttachmentFromDrive(created.id, item.id);
          }
        }
        setFilterType("");
        setProjectQuery("");
        await loadProjects("", "");
      }
      setForm(emptyForm);
      setEditingId(null);
      setLogoFile(null);
      setAttachmentFiles([]);
      setDriveLogoItems([]);
      setDriveAttachmentItems([]);
      setProjectLogoSource("local");
      setProjectAttachmentSource("local");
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
        if (taskAttachmentSource === "local") {
          for (const file of taskAttachmentFiles) {
            await uploadTaskAttachment(editingTaskId, file);
          }
        } else {
          for (const item of taskDriveAttachmentItems) {
            await importTaskAttachmentFromDrive(editingTaskId, item.id);
          }
        }
        await loadTasks();
      } else {
        const created = await createTask(payload);
        if (taskAttachmentSource === "local") {
          for (const file of taskAttachmentFiles) {
            await uploadTaskAttachment(created.id, file);
          }
        } else {
          for (const item of taskDriveAttachmentItems) {
            await importTaskAttachmentFromDrive(created.id, item.id);
          }
        }
        setTaskFilterStatus("");
        setTaskQuery("");
        await loadTasks("", "");
      }
      setTaskForm(emptyTaskForm);
      setEditingTaskId(null);
      setTaskAttachmentFiles([]);
      setTaskDriveAttachmentItems([]);
      setTaskAttachmentSource("local");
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

  async function handleDriveDisconnect() {
    try {
      await disconnectDrive();
      await loadDriveStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo desconectar Google Drive");
    }
  }

  async function handleDriveConnect() {
    setError("");
    setDriveConnectLoading(true);
    try {
      const { url } = await getDriveConnectUrl();
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar la conexion con Google Drive");
    } finally {
      setDriveConnectLoading(false);
    }
  }

  async function handleDriveUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDriveUploadError("");
    setDriveUploadResult(null);

    if (!driveUploadFile) {
      setDriveUploadError("Selecciona un archivo para subir.");
      return;
    }

    setDriveUploadSaving(true);
    try {
      const result = await uploadLocalFileToDrive(driveUploadPath || "/", driveUploadFile);
      setDriveUploadResult(result);
      setDriveUploadFile(null);
      setDriveUploadPath("/");
    } catch (err) {
      setDriveUploadError(err instanceof Error ? err.message : "No se pudo subir el archivo a Google Drive");
    } finally {
      setDriveUploadSaving(false);
    }
  }

  function startEditing(project: Project) {
    setEditingId(project.id);
    setForm({
      title: project.title,
      description: project.description,
      client_email: project.client_email,
      calendar_event_id: project.calendar_event_id,
      price: project.price,
      type: project.type,
      status: project.status,
      start_date: project.start_date,
      end_date: project.end_date
    });
    setLogoFile(null);
    setAttachmentFiles([]);
    setDriveLogoItems([]);
    setDriveAttachmentItems([]);
    setProjectLogoSource("local");
    setProjectAttachmentSource("local");
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(emptyForm);
    setLogoFile(null);
    setAttachmentFiles([]);
    setDriveLogoItems([]);
    setDriveAttachmentItems([]);
    setProjectLogoSource("local");
    setProjectAttachmentSource("local");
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
    setTaskDriveAttachmentItems([]);
    setTaskAttachmentSource("local");
  }

  function cancelTaskEditing() {
    setEditingTaskId(null);
    setTaskForm(emptyTaskForm);
    setTaskAttachmentFiles([]);
    setTaskDriveAttachmentItems([]);
    setTaskAttachmentSource("local");
  }

  function renderDriveConnectionCard() {
    return (
      <div className="rounded-xl border border-primary/15 bg-gradient-to-r from-white to-accent/10 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Google Drive y Calendar</p>
            <p className="text-sm text-muted-foreground">
              {driveStatus.connected
                ? `Conectado como ${driveStatus.google_email ?? "cuenta Google"}`
                : "Conecta tu propia cuenta para importar archivos y crear eventos de proyecto por usuario."}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={driveStatusLoading || driveConnectLoading} onClick={() => void handleDriveConnect()}>
              <Cloud className="h-4 w-4" />
              {driveConnectLoading ? "Preparando..." : driveStatus.connected ? "Reconectar" : "Conectar Google Drive"}
            </Button>
            {driveStatus.connected && (
              <Button type="button" variant="ghost" onClick={() => void handleDriveDisconnect()}>
                Desconectar
              </Button>
            )}
          </div>
        </div>
      </div>
    );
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

      <section className="container grid gap-6 py-8 lg:grid-cols-[460px_1fr] xl:grid-cols-[500px_1fr]">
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

              <div className="grid gap-4 md:grid-cols-2">
                <UploadSourceField
                  id="project_logo"
                  label="Logo"
                  source={projectLogoSource}
                  onSourceChange={(source) => {
                    setProjectLogoSource(source);
                    if (source === "local") {
                      setDriveLogoItems([]);
                    } else {
                      setLogoFile(null);
                    }
                  }}
                  localInput={
                    <Input
                      id="project_logo"
                      type="file"
                      accept="image/*"
                      onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
                    />
                  }
                  drivePicker={
                    driveStatus.connected ? (
                      <DrivePicker selectedItems={driveLogoItems} onSelectionChange={setDriveLogoItems} />
                    ) : (
                      <DriveConnectionPrompt message="Conecta Google Drive para elegir un logo desde tu propia cuenta." />
                    )
                  }
                />
                <UploadSourceField
                  id="project_attachments"
                  label="Adjuntos"
                  source={projectAttachmentSource}
                  onSourceChange={(source) => {
                    setProjectAttachmentSource(source);
                    if (source === "local") {
                      setDriveAttachmentItems([]);
                    } else {
                      setAttachmentFiles([]);
                    }
                  }}
                  localInput={
                    <Input
                      id="project_attachments"
                      type="file"
                      multiple
                      onChange={(event) => setAttachmentFiles(Array.from(event.target.files ?? []))}
                    />
                  }
                  drivePicker={
                    driveStatus.connected ? (
                      <DrivePicker multiple selectedItems={driveAttachmentItems} onSelectionChange={setDriveAttachmentItems} />
                    ) : (
                      <DriveConnectionPrompt message="Conecta Google Drive para importar adjuntos desde tu propia cuenta." />
                    )
                  }
                />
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
          {renderDriveConnectionCard()}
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
                      {project.calendar_event_id && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Calendar ID: <span className="font-medium text-foreground/80">{project.calendar_event_id}</span>
                        </p>
                      )}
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

                <UploadSourceField
                  id="task_attachments"
                  label="Archivos"
                  source={taskAttachmentSource}
                  onSourceChange={(source) => {
                    setTaskAttachmentSource(source);
                    if (source === "local") {
                      setTaskDriveAttachmentItems([]);
                    } else {
                      setTaskAttachmentFiles([]);
                    }
                  }}
                  localInput={
                    <Input
                      id="task_attachments"
                      type="file"
                      multiple
                      onChange={(event) => setTaskAttachmentFiles(Array.from(event.target.files ?? []))}
                    />
                  }
                  drivePicker={
                    driveStatus.connected ? (
                      <DrivePicker multiple selectedItems={taskDriveAttachmentItems} onSelectionChange={setTaskDriveAttachmentItems} />
                    ) : (
                      <DriveConnectionPrompt message="Conecta Google Drive para importar archivos en tareas." />
                    )
                  }
                />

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
        <div className="mb-8 border-t-2 border-black/80 pt-8">
          <div className="mb-4 max-w-2xl">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-primary/80">Subida a Drive</p>
            <h2 className="text-xl font-semibold tracking-normal">Enviar archivo a una ruta</h2>
          </div>

          <div className="max-w-3xl rounded-xl border bg-white/92 p-4 shadow-md shadow-primary/5">
            {!driveStatus.connected ? (
              <DriveConnectionPrompt message="Conecta Google Drive para subir un archivo local a una ruta concreta de tu Drive." />
            ) : (
              <form className="grid gap-4 md:grid-cols-[1fr_1fr_auto]" onSubmit={handleDriveUpload}>
                <div className="space-y-2">
                  <Label htmlFor="drive_upload_file">Archivo local</Label>
                  <Input
                    id="drive_upload_file"
                    type="file"
                    onChange={(event) => setDriveUploadFile(event.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="drive_upload_path">Ruta de Drive</Label>
                  <Input
                    id="drive_upload_path"
                    value={driveUploadPath}
                    onChange={(event) => setDriveUploadPath(event.target.value)}
                    placeholder="/Clientes/2026"
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={driveUploadSaving} className="w-full md:w-auto">
                    {driveUploadSaving ? "Subiendo..." : "Subir a Drive"}
                  </Button>
                </div>
              </form>
            )}

            {driveUploadError && (
              <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                {driveUploadError}
              </div>
            )}

            {driveUploadResult && (
              <div className="mt-4 rounded-lg border border-primary/15 bg-secondary/10 p-4 text-sm">
                <p className="font-medium">{driveUploadResult.name}</p>
                <p className="mt-1 text-muted-foreground">Ruta: {driveUploadResult.path}</p>
                <p className="mt-1 text-muted-foreground">ID: {driveUploadResult.id}</p>
              </div>
            )}
          </div>
        </div>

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
