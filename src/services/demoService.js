function createDemoRequest({ name, email, mobile, company, message }) {
  return {
    id: Date.now().toString(36),
    name: name || 'Trade Representative',
    email,
    mobile: mobile || 'Not provided',
    company: company || 'Not provided',
    message: message || '',
    createdAt: new Date().toISOString(),
  };
}

module.exports = {
  createDemoRequest,
};
