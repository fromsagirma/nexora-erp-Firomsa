/**
 * Frontend-only simulated customer fixtures for Demo Mode.
 * Mirrors Prisma Customer model fields (id, name, email, phone, address, isActive).
 */
let demoCustomers = [
  {
    id: "77777777-7777-4777-8777-777777777701",
    name: "Horizon Retail Group",
    email: "purchasing@horizonretail.example",
    phone: "+1-555-0210",
    address: "740 Market St, San Francisco, CA",
    isActive: true,
    createdAt: "2026-11-12T08:30:00.000Z",
    updatedAt: "2026-11-28T10:15:00.000Z",
    isSimulated: true,
  },
  {
    id: "77777777-7777-4777-8777-777777777702",
    name: "Crestline Logistics Inc.",
    email: "orders@crestlinelogistics.example",
    phone: "+1-555-0244",
    address: "1120 Freight Way, Dallas, TX",
    isActive: true,
    createdAt: "2026-11-16T13:45:00.000Z",
    updatedAt: "2026-11-29T09:20:00.000Z",
    isSimulated: true,
  },
  {
    id: "77777777-7777-4777-8777-777777777703",
    name: "Bluewater Distribution",
    email: "ap@bluewaterdist.example",
    phone: "+1-555-0289",
    address: "305 Pier Ave, Boston, MA",
    isActive: true,
    createdAt: "2026-11-19T15:10:00.000Z",
    updatedAt: "2026-11-30T11:00:00.000Z",
    isSimulated: true,
  },
  {
    id: "77777777-7777-4777-8777-777777777704",
    name: "Silverleaf Stores (Archived)",
    email: "contact@silverleaf.example",
    phone: "+1-555-0201",
    address: "90 Oak Blvd, Portland, OR",
    isActive: false,
    createdAt: "2026-11-05T09:00:00.000Z",
    updatedAt: "2026-11-22T17:30:00.000Z",
    isSimulated: true,
  },
];

export const customersDemo = {
  getCustomersSnapshot: () => demoCustomers.map((c) => ({ ...c })),

  listCustomers: async ({ page = 1, limit = 10, search = "", isActive, sort = "name ASC" } = {}) => {
    let filtered = [...demoCustomers];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q))
      );
    }

    if (isActive === "true" || isActive === true) {
      filtered = filtered.filter((c) => c.isActive);
    } else if (isActive === "false" || isActive === false) {
      filtered = filtered.filter((c) => !c.isActive);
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

  createCustomer: async (payload) => {
    const duplicate = demoCustomers.find(
      (c) => c.name.toLowerCase() === payload.name.trim().toLowerCase()
    );
    if (duplicate) {
      throw { status: 409, message: "A simulated customer with this name already exists." };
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
    demoCustomers = [created, ...demoCustomers];
    return {
      success: true,
      message: "Simulated customer created in Demo Mode (no backend changes).",
      data: created,
    };
  },

  updateCustomer: async (id, payload) => {
    const idx = demoCustomers.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw { status: 404, message: "Simulated customer not found." };
    }

    const duplicate = demoCustomers.find(
      (c) => c.id !== id && c.name.toLowerCase() === payload.name.trim().toLowerCase()
    );
    if (duplicate) {
      throw { status: 409, message: "Another simulated customer already uses this name." };
    }

    const updated = {
      ...demoCustomers[idx],
      name: payload.name.trim(),
      email: payload.email?.trim() || null,
      phone: payload.phone?.trim() || null,
      address: payload.address?.trim() || null,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : demoCustomers[idx].isActive,
      updatedAt: new Date().toISOString(),
    };
    demoCustomers = demoCustomers.map((c) => (c.id === id ? updated : c));
    return {
      success: true,
      message: "Simulated customer updated in Demo Mode (no backend changes).",
      data: updated,
    };
  },
};
