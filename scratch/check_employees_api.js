
const axios = require('axios');

async function checkData() {
    try {
        const res = await axios.get('http://localhost:3114/api/employees');
        console.log('Employees:', JSON.stringify(res.data, null, 2));
    } catch (err) {
        console.error('Error:', err.message);
    }
}

checkData();
