const http = require('http');

function request(path, method = 'GET', data = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3114,
            path: `/api${path}`,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body || '{}') });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);

        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

async function runTests() {
    console.log("1. Get Departments");
    let deps = await request('/departments');
    console.log(`Status: ${deps.status}, Count: ${deps.data.length || 0}`);

    console.log("\n2. Get Employees");
    let emps = await request('/employees');
    console.log(`Status: ${emps.status}, Count: ${emps.data.length || 0}`);

    console.log("\n3. Get Attendance");
    let atts = await request('/attendance');
    console.log(`Status: ${atts.status}`);

    console.log("\n4. Get Leave");
    let leaves = await request('/leave');
    console.log(`Status: ${leaves.status}`);

    console.log("\n5. Get Payroll");
    let payrolls = await request('/payroll');
    console.log(`Status: ${payrolls.status}`);
}

runTests().catch(console.error);
