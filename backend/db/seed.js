require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

if (process.env.NODE_ENV === 'production') {
    console.error('Seed is for local demo data only.');
    process.exit(1);
}

const PASSWORD = 'demo12345';
const PEOPLE = [
    ['Super Admin', 'admin@demo.test', 1],
    ['Rahim', 'rahim@demo.test', 0],
    ['Karim', 'karim@demo.test', 0],
    ['Tania', 'tania@demo.test', 0],
    ['Sakib', 'sakib@demo.test', 0],
];
const ROLES = { Rahim: 'manager', Karim: 'member', Tania: 'member', Sakib: 'member' };

(async () => {
    const db = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        port: process.env.DB_PORT || 3306,
    });

    const hash = await bcrypt.hash(PASSWORD, 10);
    const ids = {};
    for (const [name, email, admin] of PEOPLE) {
        const [ex] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
        if (ex.length) { ids[name] = ex[0].id; continue; }
        const [r] = await db.query(
            'INSERT INTO users (name, email, password_hash, is_super_admin) VALUES (?, ?, ?, ?)',
            [name, email, hash, admin]
        );
        ids[name] = r.insertId;
    }

    const [t] = await db.query("SELECT id FROM tenants WHERE join_code = 'SUN-0001'");
    let tid;
    if (t.length) tid = t[0].id;
    else {
        const [r] = await db.query(
            "INSERT INTO tenants (name, type, join_code, created_by) VALUES ('Sunrise Mess', 'mess', 'SUN-0001', ?)",
            [ids.Rahim]
        );
        tid = r.insertId;
    }

    for (const [name, role] of Object.entries(ROLES)) {
        await db.query(
            `INSERT INTO memberships (tenant_id, user_id, role, status) VALUES (?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE role = VALUES(role), status = 'active'`,
            [tid, ids[name], role]
        );
    }

    const base = Date.now() + 6 * 3600 * 1000; // Bangladesh time
    for (let i = 1; i <= 5; i++) {
        const date = new Date(base + i * 86400000).toISOString().slice(0, 10);
        for (const name of Object.keys(ROLES)) {
            const breakfast = name === 'Tania' ? 1 : 0;
            const dinner = name === 'Sakib' && i === 2 ? 0 : 1;
            await db.query(
                `INSERT INTO meals (tenant_id, user_id, meal_date, breakfast, lunch, dinner, updated_by)
         VALUES (?, ?, ?, ?, 1, ?, ?)
         ON DUPLICATE KEY UPDATE breakfast = VALUES(breakfast), lunch = VALUES(lunch), dinner = VALUES(dinner)`,
                [tid, ids[name], date, breakfast, dinner, ids[name]]
            );
        }
    }

    console.log('Seed done. Login: karim@demo.test / rahim@demo.test, password: ' + PASSWORD);
    await db.end();
})().catch((e) => {
    console.error('Seed failed:', e.message);
    process.exit(1);
});