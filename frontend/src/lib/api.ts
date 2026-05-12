export type Project = {
  id: number;
  title: string;
  description: string | null;
  client_email: string | null;
  calendar_event_id: string | null;
  price: string;
  type: string;
  status: TaskStatus;
  start_date: string;
  end_date: string;
  logo_filename: string | null;
  attachments: ProjectAttachment[];
  created_at: string;
  updated_at: string;
};

export type ProjectPayload = {
  title: string;
  description: string | null;
  client_email: string | null;
  calendar_event_id: string | null;
  price: string;
  type: string;
  status: TaskStatus;
  start_date: string;
  end_date: string;
};

export type ProjectAttachment = {
  id: string;
  filename: string;
  object_name: string;
  content_type: string;
  size: number;
};

export type DriveItem = {
  id: string;
  name: string;
  mime_type: string;
  kind: "folder" | "file";
  web_view_link: string | null;
  size: number | null;
  modified_time: string | null;
};

export type DriveConnectionStatus = {
  connected: boolean;
  google_email: string | null;
  created_at: string | null;
};

export type DriveUploadResult = {
  id: string;
  name: string;
  path: string;
  web_view_link: string | null;
};

export type DriveConnectPayload = {
  url: string;
};

export type TaskStatus = "pendiente" | "en progreso" | "completada";

export type Task = {
  id: number;
  title: string;
  description: string | null;
  client_email: string | null;
  due_date: string | null;
  status: TaskStatus;
  attachments: ProjectAttachment[];
  created_at: string;
  updated_at: string;
};

export type TaskPayload = {
  title: string;
  description: string | null;
  client_email: string | null;
  due_date: string | null;
  status: TaskStatus;
};

export type MailboxMessage = {
  id: number;
  message_id: string;
  sender: string | null;
  subject: string | null;
  received_at: string | null;
  snippet: string | null;
  created_at: string;
};

const endpoint = "/api/projects";
const tasksEndpoint = "/api/tasks";
const requestTimeoutMs = 8000;
const clientStorageKey = "webstack_client_id";

function getClientId() {
  const existing = window.localStorage.getItem(clientStorageKey);
  if (existing) {
    return existing;
  }
  const next = window.crypto?.randomUUID?.() ?? `client-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(clientStorageKey, next);
  return next;
}

export function getDriveClientId() {
  return getClientId();
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        "X-Client-Id": getClientId(),
        ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...options?.headers
      },
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("La peticion tardo demasiado. Revisa que PostgreSQL y FastAPI esten activos.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Error inesperado" }));
    throw new Error(Array.isArray(error.detail) ? error.detail[0]?.msg : error.detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function getProjects(params?: { type?: string; q?: string }) {
  const search = new URLSearchParams();
  if (params?.type) search.set("type", params.type);
  if (params?.q) search.set("q", params.q);
  const suffix = search.size ? `?${search.toString()}` : "";
  return request<Project[]>(`${endpoint}${suffix}`);
}

export function createProject(payload: ProjectPayload) {
  return request<Project>(endpoint, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateProject(id: number, payload: ProjectPayload) {
  return request<Project>(`${endpoint}/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function deleteProject(id: number) {
  return request<void>(`${endpoint}/${id}`, {
    method: "DELETE"
  });
}

export function notifyProjectClient(id: number) {
  return request<{ status: string }>(`${endpoint}/${id}/notify-client`, {
    method: "POST"
  });
}

export function uploadProjectLogo(id: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return request<Project>(`${endpoint}/${id}/logo`, {
    method: "POST",
    headers: {},
    body: formData
  });
}

export function uploadProjectAttachment(id: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return request<Project>(`${endpoint}/${id}/attachments`, {
    method: "POST",
    headers: {},
    body: formData
  });
}

export function importProjectLogoFromDrive(id: number, fileId: string) {
  return request<Project>(`${endpoint}/${id}/logo/from-drive`, {
    method: "POST",
    body: JSON.stringify({ file_id: fileId })
  });
}

export function importProjectAttachmentFromDrive(id: number, fileId: string) {
  return request<Project>(`${endpoint}/${id}/attachments/from-drive`, {
    method: "POST",
    body: JSON.stringify({ file_id: fileId })
  });
}

export function getTasks(params?: { status?: string; q?: string }) {
  const search = new URLSearchParams();
  if (params?.status) search.set("status", params.status);
  if (params?.q) search.set("q", params.q);
  const suffix = search.size ? `?${search.toString()}` : "";
  return request<Task[]>(`${tasksEndpoint}${suffix}`);
}

export function createTask(payload: TaskPayload) {
  return request<Task>(tasksEndpoint, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateTask(id: number, payload: TaskPayload) {
  return request<Task>(`${tasksEndpoint}/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function deleteTask(id: number) {
  return request<void>(`${tasksEndpoint}/${id}`, {
    method: "DELETE"
  });
}

export function uploadTaskAttachment(id: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return request<Task>(`${tasksEndpoint}/${id}/attachments`, {
    method: "POST",
    headers: {},
    body: formData
  });
}

export function importTaskAttachmentFromDrive(id: number, fileId: string) {
  return request<Task>(`${tasksEndpoint}/${id}/attachments/from-drive`, {
    method: "POST",
    body: JSON.stringify({ file_id: fileId })
  });
}

export function notifyTaskClient(id: number) {
  return request<{ status: string }>(`${tasksEndpoint}/${id}/notify-client`, {
    method: "POST"
  });
}

export function getMailboxMessages() {
  return request<MailboxMessage[]>("/api/mailbox/messages");
}

export function syncMailbox() {
  return request<{ synced: number }>("/api/mailbox/sync", {
    method: "POST"
  });
}

export function listDriveItems(path: string) {
  const search = new URLSearchParams();
  search.set("path", path || "/");
  return request<DriveItem[]>(`/api/drive/list?${search.toString()}`);
}

export function getDriveStatus() {
  return request<DriveConnectionStatus>("/api/drive/status");
}

export function disconnectDrive() {
  return request<{ status: string }>("/api/drive/disconnect", {
    method: "DELETE"
  });
}

export function buildDriveConnectUrl() {
  const search = new URLSearchParams();
  search.set("x_client_id", getClientId());
  return `/api/drive/oauth/start?${search.toString()}`;
}

export function getDriveConnectUrl() {
  return request<DriveConnectPayload>("/api/drive/oauth/url");
}

export function uploadLocalFileToDrive(path: string, file: File) {
  const formData = new FormData();
  formData.append("path", path);
  formData.append("file", file);
  return request<DriveUploadResult>("/api/drive/upload", {
    method: "POST",
    headers: {},
    body: formData
  });
}
