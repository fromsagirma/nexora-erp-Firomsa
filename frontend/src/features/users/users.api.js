import { api } from "@/lib/api";

export const usersApi = {
  listUsers: (params) => api.get("/users", { params }),
  createUser: (payload) => api.post("/users", payload),
  updateUser: (id, payload) => api.put(`/users/${id}`, payload),
  updateUserStatus: (id, isActive) => api.patch(`/users/${id}/status`, { isActive }),
};
