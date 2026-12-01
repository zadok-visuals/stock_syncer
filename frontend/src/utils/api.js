export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/**
 * Drop the session and send the user to sign in again.
 *
 * Called on a 401 so an expired or revoked token produces one clean redirect
 * instead of an opaque failure in every component that happens to be fetching.
 */
const handleUnauthorized = () => {
  try {
    localStorage.removeItem('token');
  } catch {
    // Private browsing / blocked storage — nothing to clear.
  }
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.replace('/login');
  }
};

const fetchWithAuth = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  const response = await fetch(`${API_URL}${url}`, { ...options, headers });

  // An expired or revoked token should log the user out once, not surface as a
  // per-call error in whichever component happened to be fetching.
  if (response.status === 401) {
    handleUnauthorized();
    const err = new Error('Your session has expired. Please sign in again.');
    err.status = 401;
    throw err;
  }

  // 204 and other empty successes carry no body to parse.
  if (response.status === 204 || response.headers.get('content-length') === '0') {
    if (!response.ok) {
      const err = new Error(`Unexpected server response (status ${response.status})`);
      err.status = response.status;
      throw err;
    }
    return null;
  }

  // A proxy error page, a gateway timeout or an HTML stack trace used to reach
  // response.json() and fail with an unreadable JSON parse error.
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const err = new Error(`Unexpected server response (status ${response.status})`);
    err.status = response.status;
    throw err;
  }

  const data = await response.json();

  if (!response.ok) {
    const err = new Error(data.error || data.message || 'API Request Failed');
    err.status = response.status;
    err.response = { data };
    throw err;
  }
  return data;
};

// === Default export: axios-style object for Vendor/SuperAdmin pages ===
const api = {
  get: (url) => fetchWithAuth(url).then(data => ({ data })),
  post: (url, body) => fetchWithAuth(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(data => ({ data })),
  put: (url, body) => fetchWithAuth(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  }).then(data => ({ data })),
};

export default api;

// === Named exports: used by Admin/Staff pages ===

export const loginCall = async (email, password) => {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  
  const data = await response.json();
  if (!response.ok) {
    const err = new Error(data.error || 'Login failed');
    err.status = response.status;
    // A supermarket admin whose store has not been approved yet is refused
    // here with this flag, so the sign-in page can explain why instead of
    // showing it as a credentials failure.
    err.pendingApproval = data.pendingApproval === true;
    throw err;
  }
  return data;
};

export const fetchProfileCall = async (token) => {
  const response = await fetch(`${API_URL}/users/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to fetch profile');
  return data;
};

// Dashboard
export const getDashboardStats = () => fetchWithAuth('/dashboard/stats');

// Products
export const getProducts = () => fetchWithAuth('/products');
export const addProduct = (product) => fetchWithAuth('/products', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(product),
});
export const editProduct = (productId, product) => fetchWithAuth(`/products/${productId}`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(product),
});
export const updateStock = (productId, quantity) => fetchWithAuth(`/products/${productId}/stock`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ quantity }),
});
export const updateProductVendors = (productId, vendorIds) => fetchWithAuth(`/products/${productId}/vendors`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ vendorIds }),
});
export const createVendorInline = (company_name) => fetchWithAuth('/vendors/inline', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ company_name }),
});
export const bulkUploadCSV = async (file) => {
  const token = localStorage.getItem('token');
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await fetch(`${API_URL}/products/bulk-upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Upload failed');
  return data;
};

export const bulkResolveStock = (updates) => fetchWithAuth('/products/bulk-resolve-stock', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ updates }),
});

// Vendors
export const getVendors = () => fetchWithAuth('/vendors');
export const addVendor = (vendor) => fetchWithAuth('/vendors', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(vendor),
});
export const resendVendorInvite = (vendorId) => fetchWithAuth(`/vendors/${vendorId}/resend-invite`, { method: 'POST' });
export const suspendVendor = (vendorId) => fetchWithAuth(`/vendors/${vendorId}/suspend`, { method: 'PUT' });
export const updateVendorEmail = (vendorId, payload) => fetchWithAuth(`/vendors/${vendorId}/update-email`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
export const bulkInviteVendors = (vendors) => fetchWithAuth('/vendors/bulk-invite', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ vendors }),
});
export const bulkUploadVendorsCSV = async (file) => {
  const token = localStorage.getItem('token');
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await fetch(`${API_URL}/vendors/bulk-upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Upload failed');
  return data;
};
// Staff
export const getStaff = () => fetchWithAuth('/staff');
export const inviteStaff = (staff) => fetchWithAuth('/staff', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(staff),
});
export const resendStaffInvite = (inviteId) => fetchWithAuth(`/staff/${inviteId}/resend-invite`, { method: 'POST' });
export const deactivateStaff = (userId) => fetchWithAuth(`/staff/${userId}/deactivate`, { method: 'PUT' });
export const reactivateStaff = (userId) => fetchWithAuth(`/staff/${userId}/reactivate`, { method: 'PUT' });

// Alerts
export const getAlerts = () => fetchWithAuth('/alerts');

// License status (for in-app expiry banner)
export const getLicenseStatus = () => fetchWithAuth('/dashboard/license-status');

// Billing cycle self-service (supermarket admin)
export const updateBillingCycle = (billing_cycle) => fetchWithAuth('/dashboard/billing-cycle', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ billing_cycle }),
});

// Password reset
export const forgotPasswordCall = async (email) => {
  const response = await fetch(`${API_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
};

export const resetPasswordCall = async (token, newPassword) => {
  const response = await fetch(`${API_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not reset password');
  return data;
};

// Email unsubscribe (link arrives in email footers as ?e=<email>&t=<token>)
export const unsubscribeCall = async (email, token) => {
  const response = await fetch(`${API_URL}/auth/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, token }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not unsubscribe');
  return data;
};

// ─── Smart import pipeline ───────────────────────────────────────────────────

const uploadTo = async (path, file, extraFields = {}) => {
  const token = localStorage.getItem('token');
  const formData = new FormData();
  formData.append('file', file);
  Object.entries(extraFields).forEach(([k, v]) => formData.append(k, v));

  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected server response (status ${response.status})`);
  }

  const data = await response.json();
  if (!response.ok) {
    const err = new Error(data.error || 'Upload failed');
    err.response = { data };
    throw err;
  }
  return data;
};

/** Reads headers + 3 sample rows. Writes nothing to the database. */
export const importPreview = (file) => uploadTo('/import/preview', file);

/** Applies a column mapping and imports the rows. */
export const importConfirm = (file, columnMap) =>
  uploadTo('/import/confirm', file, { columnMap: JSON.stringify(columnMap) });

export const getImportTemplates = () => fetchWithAuth('/import/templates');

export const saveImportTemplate = (name, columnMap) => fetchWithAuth('/import/save-template', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, columnMap }),
});

// Scan-to-print barcode lookup
export const lookupBarcode = (barcode) =>
  fetchWithAuth(`/products/lookup?barcode=${encodeURIComponent(barcode)}`);

// ─── Point of sale ───────────────────────────────────────────────────────────

/**
 * Ring up a sale. Only product ids and quantities go up — the server reads
 * each unit_price from the database, so the prices shown in the cart are
 * never what the customer is charged on.
 */
export const posCheckout = (payload) => fetchWithAuth('/pos/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});

export const getPosSales = (page = 1, limit = 25) =>
  fetchWithAuth(`/pos/sales?page=${page}&limit=${limit}`);

export const getPosSale = (saleId) => fetchWithAuth(`/pos/sales/${saleId}`);
