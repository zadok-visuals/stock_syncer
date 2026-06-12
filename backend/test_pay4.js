require('dotenv').config();
const axios = require('axios');
const jwt = require('jsonwebtoken');

async function test() {
    const token = jwt.sign({ id: 1, role: 'VENDOR' }, process.env.JWT_SECRET);
    try {
        const res = await axios.post('http://localhost:5000/api/payments/initiate', {
            entityId: 1,
            entityType: 'vendor',
            amount: "5000.00",
            email: 'test@test.com',
            name: 'Test'
        }, {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log("SUCCESS:", res.data);
    } catch(err) {
        console.error("ERROR:", err.response ? err.response.data : err.message);
    }
}
test();
