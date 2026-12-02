/**
 * Frontend-only simulated supplier fixtures for Demo Mode.
 */
let demoSuppliers = [
  {
    id: "66666666-6666-4666-8666-666666666601",
    name: "Apex Industrial Supply Co.",
    email: "orders@apexsupply.example",
    phone: "+1-555-0142",
    address: "420 Commerce Park, Chicago, IL",
    isActive: true,
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-11-28T14:20:00.000Z",
    isSimulated: true,
  },
  {
    id: "66666666-6666-4666-8666-666666666602",
    name: "Meridian Packaging Ltd.",
    email: "sales@meridianpack.example",
    phone: "+1-555-0198",
    address: "88 Harbor Blvd, Seattle, WA",
    isActive: true,
    createdAt: "2026-11-18T11:30:00.000Z",
    updatedAt: "2026-11-29T16:10:00.000Z",
    isSimulated: true,
  },
  {
    id: "66666666-6666-4666-8666-666666666603",
    name: "Northstar Hardware Group",
    email: "info@northstar.example",
    phone: "+1-555-0115",
    address: "1500 Mill Rd, Austin, TX",
    isActive: false,
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-20T10:00:00.000Z",
    isSimulated: true,
  },
];

export const suppliersDemo = {
  listSuppliers: async ({ page = 1, limit = 10, search = "", isActive, sort = "name ASC" } = {}) => {
    let filtered = [...demoSuppliers];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.email && s.email.toLowerCase().includes(q)) ||
          (s.phone && s.phone.toLowerCase().includes(q))
      );
    }

    if (isActive === "true" || isActive === true) {
      filtered = filtered.filter((s) => s.isActive);
    } else if (isActive === "false" || isActive === false) {
      filtered = filtered.filter((s) => !s.isActive);
    }

    filtered.sort((a, b) => {
      if (sort === "name DESC") return b.name.localeCompare(a.name);
      if (sort === "createdAt DESC") return b.createdAt.localeCompare(a.createdAt);
      return a.name.localeCompare(b.name);
    });

    const total = filtered.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      data: { items, total, page, pages, limit },
    };
  },

  createSupplier: async (payload) => {
    const duplicate = demoSuppliers.find(
      (s) => s.name.toLowerCase() === payload.name.trim().toLowerCase()
    );
    if (duplicate) {
      throw { status: 409, message: "A simulated supplier with this name already exists." };
    }

    const now = new Date().toISOString();
    const created = {
      id: crypto.randomUUID(),
      name: payload.name.trim(),
      email: payload.email?.trim() || null,
      phone: payload.phone?.trim() || null,
      address: payload.address?.trim() || null,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
      createdAt: now,
      updatedAt: now,
      isSimulated: true,
    };
    demoSuppliers = [created, ...demoSuppliers];
    return {
      success: true,
      message: "Simulated supplier created in Demo Mode (no backend changes).",
      data: created,
    };
  },

  updateSupplier: async (id, payload) => {
    const existing = demoSuppliers.find((s) => s.id === id);
    if (!existing) {
      throw { status: 404, message: "Simulated supplier not found." };
    }
    const updated = {
      ...existing,
      name: payload.name.trim(),
      email: payload.email?.trim() || null,
      phone: payload.phone?.trim() || null,
      address: payload.address?.trim() || null,
      isActive: Boolean(payload.isActive),
      updatedAt: new Date().toISOString(),
    };
    demoSuppliers = demoSuppliers.map((s) => (s.id === id ? updated : s));
    return {
      success: true,
      message: "Simulated supplier updated in Demo Mode (no backend changes).",
      data: updated,
    };
  },
};
