export const API_URL = 'http://localhost:5000/api';

const fetchWithAuth = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  const response = await fetch(`${API_URL}${url}`, { ...options, headers });
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || 'API Request Failed');
  }
  return data;
};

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
export const updateStock = (productId, quantity) => fetchWithAuth(`/products/${productId}/stock`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ quantity }),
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

// Vendors
export const getVendors = () => fetchWithAuth('/vendors');
export const addVendor = (vendor) => fetchWithAuth('/vendors', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(vendor),
});
export const suspendVendor = (vendorId) => fetchWithAuth(`/vendors/${vendorId}/suspend`, { method: 'PUT' });

// Staff
export const getStaff = () => fetchWithAuth('/staff');
export const inviteStaff = (staff) => fetchWithAuth('/staff', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(staff),
});
export const deactivateStaff = (userId) => fetchWithAuth(`/staff/${userId}/deactivate`, { method: 'PUT' });

// Alerts
export const getAlerts = () => fetchWithAuth('/alerts');
