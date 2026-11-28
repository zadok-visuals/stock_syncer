export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const fetchWithAuth = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  const response = await fetch(`${API_URL}${url}`, { ...options, headers });
  const data = await response.json();
  
  if (!response.ok) {
    const err = new Error(data.error || 'API Request Failed');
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
  if (!response.ok) throw new Error(data.error || 'Login failed');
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
