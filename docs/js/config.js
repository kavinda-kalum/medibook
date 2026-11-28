// ⚙️ Change RENDER_URL to your Render web service URL after you deploy the backend.
const RENDER_URL = 'https://medibook-api-1aji.onrender.com';

const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname) || location.protocol === 'file:';
window.MEDIBOOK_CONFIG = {
  API_BASE: isLocal ? 'http://localhost:5000' : RENDER_URL,
  HOSPITAL: {
    name: 'MediBook Hospital',
    phone: '+94 81 222 3344',
    email: 'info@medibook.lk',
    address: '45 Peradeniya Road, Kandy',
    hours: 'Mon - Sat: 8:00 AM - 8:00 PM'
  }
};
