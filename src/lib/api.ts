export type Project = {
  id: number;
  title: string;
  price: string;
  type: string;
  start_date: string;
  end_date: string;
  created_at: string;
  updated_at: string;
};

export type ProjectPayload = {
  title: string;
  price: string;
  type: string;
  start_date: string;
  end_date: string;
};

export type TaskStatus = "pendiente" | "en progreso" | "completada";

export type Task = {
  id: number;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
};

export type TaskPayload = {
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
};

const endpoint = "/api/projects";
const tasksEndpoint = "/api/tasks";
const requestTimeoutMs = 8000;

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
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

export function getProjects(type?: string) {
  const params = type ? `?type=${encodeURIComponent(type)}` : "";
  return request<Project[]>(`${endpoint}${params}`);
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

export function getTasks(status?: string) {
  const params = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<Task[]>(`${tasksEndpoint}${params}`);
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
