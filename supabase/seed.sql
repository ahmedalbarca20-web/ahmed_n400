-- =============================================================================
-- HR — بذور تجريبية كاملة (إعادة التشغيل آمنة لنفس معرفات الشركات)
-- =============================================================================
-- نفّذ بعد: schema.sql ثم migrations (002, 004, 005) أو أي سكربت إعداد يضيف
-- company_subscriptions و attendance و biometric_device_settings.
-- user_profiles: تربط بـ auth.users — أنشئ المستخدمين من لوحة Supabase ثم أدرج الصفوف (قالب أسفل الملف).
-- =============================================================================

BEGIN;

-- أعمدة اختيارية شائعة
ALTER TABLE companies ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES companies(id);
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS allowances numeric NOT NULL DEFAULT 0;
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS status text DEFAULT 'paid';
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES companies(id);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS status text DEFAULT 'present';

CREATE TABLE IF NOT EXISTS company_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  plan_name text NOT NULL,
  billing_period text NOT NULL CHECK (billing_period IN ('monthly', 'annual')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  max_employees integer NOT NULL DEFAULT 0,
  max_devices integer NOT NULL DEFAULT 0,
  max_monthly_hours integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  device_id uuid REFERENCES biometric_devices(id),
  check_in timestamptz NOT NULL,
  check_out timestamptz,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'late', 'on_leave', 'half_day')),
  duration integer,
  late_minutes integer NOT NULL DEFAULT 0,
  notes text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('device', 'manual', 'imported')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES companies(id),
  title text NOT NULL,
  description text,
  assigned_to uuid REFERENCES employees(id),
  assigned_by uuid,
  due_date date,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  priority text DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  employee_id uuid REFERENCES employees(id) ON DELETE SET NULL,
  name text NOT NULL,
  type text NOT NULL,
  serial_number text,
  purchase_date date,
  value decimal(10,2) DEFAULT 0,
  status text DEFAULT 'in_store',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_url text,
  expiry_date date,
  is_verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  title text NOT NULL,
  department_id uuid REFERENCES departments(id),
  type text DEFAULT 'full_time',
  location text,
  description text,
  requirements text,
  salary_range_min decimal(10,2),
  salary_range_max decimal(10,2),
  status text DEFAULT 'open',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text,
  phone text,
  resume_url text,
  status text DEFAULT 'new',
  rating int DEFAULT 0,
  notes text,
  applied_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) UNIQUE,
  work_days jsonb DEFAULT '["Sun","Mon","Tue","Wed","Thu"]',
  work_hours_start time DEFAULT '08:00',
  work_hours_end time DEFAULT '17:00',
  late_threshold_minutes integer DEFAULT 15,
  overtime_rate numeric DEFAULT 1.5,
  annual_leave_days integer DEFAULT 21,
  sick_leave_days integer DEFAULT 30,
  currency text DEFAULT 'IQD',
  date_format text DEFAULT 'DD/MM/YYYY',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS biometric_device_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES biometric_devices(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'Asia/Baghdad',
  sync_interval_minutes integer NOT NULL DEFAULT 5,
  retry_count integer NOT NULL DEFAULT 3,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- إزالة بيانات تجريبية سابقة (نفس معرفات الشركات الثلاثة)
-- ---------------------------------------------------------------------------
DELETE FROM raw_attendance_logs WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM attendance WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM attendance_records WHERE employee_id IN (
  SELECT id FROM employees WHERE company_id IN (
    '10000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003'
  )
);
DELETE FROM payroll WHERE employee_id IN (
  SELECT id FROM employees WHERE company_id IN (
    '10000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003'
  )
);
DELETE FROM leave_requests WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM performance_reviews WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM tasks WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM candidates WHERE job_id IN (
  SELECT id FROM jobs WHERE company_id IN (
    '10000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003'
  )
);
DELETE FROM jobs WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM assets WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM employee_documents WHERE employee_id IN (
  SELECT id FROM employees WHERE company_id IN (
    '10000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003'
  )
);
DELETE FROM user_profiles WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM biometric_device_settings WHERE device_id IN (
  SELECT id FROM biometric_devices WHERE company_id IN (
    '10000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003'
  )
);
DELETE FROM employees WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM departments WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM biometric_devices WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM company_settings WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM company_subscriptions WHERE company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);
DELETE FROM companies WHERE id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);

-- ---------------------------------------------------------------------------
-- شركات + أقسام + أجهزة
-- ---------------------------------------------------------------------------
INSERT INTO companies (id, name, name_en, email, phone, address, created_at) VALUES
('10000000-0000-0000-0000-000000000001', 'شركة الرافدين للتكنولوجيا', 'Al-Rafideen Tech', 'info-a@hr-demo.local', '+9647700000001', 'بغداد، المنصور', now()),
('10000000-0000-0000-0000-000000000002', 'مصنع النور الصناعي', 'Al-Noor Factory', 'info-b@hr-demo.local', '+9647700000002', 'البصرة، المنطقة الصناعية', now()),
('10000000-0000-0000-0000-000000000003', 'استشارات العراق المتقدمة', 'Iraq Advanced Consultancy', 'info-c@hr-demo.local', '+9647700000003', 'أربيل، شارع جولان', now());

INSERT INTO departments (id, company_id, name, description, created_at) VALUES
('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'الموارد البشرية', 'Human Resources', now()),
('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'تطوير البرمجيات', 'Software Development', now()),
('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'الإدارة', 'Management', now()),
('20000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000002', 'الإنتاج', 'Production Line', now()),
('20000000-0000-0000-0000-000000000012', '10000000-0000-0000-0000-000000000002', 'الجودة', 'Quality Control', now()),
('20000000-0000-0000-0000-000000000013', '10000000-0000-0000-0000-000000000002', 'الصيانة', 'Maintenance', now()),
('20000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000003', 'الاستشارات', 'Consulting Services', now());

INSERT INTO biometric_devices (id, company_id, device_name, device_type, ip_address, port, serial_number, status, last_sync_at, created_at) VALUES
('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'بصمة المدخل الرئيسي', 'ZKTeco', '192.168.1.101', 4370, 'ZK-RF-001', 'active', now(), now()),
('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'قاعة التطوير', 'FingerTec', '192.168.1.102', 80, 'FT-RF-002', 'active', now(), now()),
('50000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000002', 'خط الإنتاج 1', 'ZKTeco', '192.168.2.10', 4370, 'ZK-NR-011', 'active', now(), now()),
('50000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000003', 'مكتب أربيل', 'FingerTec', '192.168.3.20', 80, 'FT-CS-021', 'active', now(), now());

INSERT INTO biometric_device_settings (device_id, timezone, sync_interval_minutes, is_enabled)
SELECT bd.id, 'Asia/Baghdad', 5, true
FROM biometric_devices bd
WHERE bd.id IN (
  '50000000-0000-0000-0000-000000000001',
  '50000000-0000-0000-0000-000000000002',
  '50000000-0000-0000-0000-000000000011',
  '50000000-0000-0000-0000-000000000021'
)
AND NOT EXISTS (
  SELECT 1 FROM biometric_device_settings s WHERE s.device_id = bd.id
);

-- ---------------------------------------------------------------------------
-- 14 موظفاً
-- ---------------------------------------------------------------------------
INSERT INTO employees (id, company_id, full_name, email, department_id, role, salary, hire_date, status, created_at) VALUES
('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'أحمد محمود', 'hr.rafideen@hr-demo.local', '20000000-0000-0000-0000-000000000001', 'hr_manager', 4000, '2025-01-01', 'active', now()),
('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'فاطمة علي', 'fatima.w1@hr-demo.local', '20000000-0000-0000-0000-000000000001', 'employee', 3000, '2025-01-15', 'active', now()),
('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'محمد الكاظمي', 'mohammed.k@hr-demo.local', '20000000-0000-0000-0000-000000000003', 'employee', 4500, '2025-02-01', 'active', now()),
('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'علي حسن', 'ali.w1@hr-demo.local', '20000000-0000-0000-0000-000000000002', 'employee', 3500, '2025-02-10', 'active', now()),
('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', 'هند خالد', 'hind.k@hr-demo.local', '20000000-0000-0000-0000-000000000002', 'employee', 3200, '2025-03-01', 'active', now()),
('30000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', 'سارة عماد', 'sara.e@hr-demo.local', '20000000-0000-0000-0000-000000000002', 'employee', 3100, '2025-03-15', 'active', now()),
('30000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000001', 'عمر إبراهيم', 'omar.i@hr-demo.local', '20000000-0000-0000-0000-000000000003', 'employee', 2900, '2025-04-01', 'active', now()),
('30000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000002', 'يوسف محمد', 'hr.alnoor@hr-demo.local', '20000000-0000-0000-0000-000000000011', 'hr_manager', 2800, '2025-01-10', 'active', now()),
('30000000-0000-0000-0000-000000000012', '10000000-0000-0000-0000-000000000002', 'ليلى حميد', 'laila.w1@hr-demo.local', '20000000-0000-0000-0000-000000000011', 'employee', 2600, '2025-01-20', 'active', now()),
('30000000-0000-0000-0000-000000000013', '10000000-0000-0000-0000-000000000002', 'خالد ياسين', 'khaled.y@hr-demo.local', '20000000-0000-0000-0000-000000000012', 'employee', 2700, '2025-02-05', 'active', now()),
('30000000-0000-0000-0000-000000000014', '10000000-0000-0000-0000-000000000002', 'مريم كاظم', 'mariam.k@hr-demo.local', '20000000-0000-0000-0000-000000000013', 'employee', 3000, '2025-02-20', 'active', now()),
('30000000-0000-0000-0000-000000000015', '10000000-0000-0000-0000-000000000002', 'جابر رشيد', 'jaber.r@hr-demo.local', '20000000-0000-0000-0000-000000000013', 'employee', 2950, '2025-03-01', 'active', now()),
('30000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000003', 'ريا محمود', 'admin.consult@hr-demo.local', '20000000-0000-0000-0000-000000000021', 'admin', 4300, '2025-01-05', 'active', now()),
('30000000-0000-0000-0000-000000000022', '10000000-0000-0000-0000-000000000003', 'نور أحمد', 'noor.a@hr-demo.local', '20000000-0000-0000-0000-000000000021', 'employee', 3800, '2025-02-01', 'active', now());

INSERT INTO company_subscriptions (id, company_id, plan_name, billing_period, start_date, end_date, max_employees, max_devices, max_monthly_hours, status) VALUES
('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Premium', 'annual', '2025-01-01', '2027-01-01', 50, 10, 10000, 'active'),
('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Enterprise', 'annual', '2025-01-01', '2027-01-01', 100, 20, 20000, 'active'),
('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'Business', 'monthly', '2026-01-01', '2027-12-31', 25, 5, 5000, 'active');

INSERT INTO company_settings (company_id, currency, work_hours_start, work_hours_end, updated_at) VALUES
('10000000-0000-0000-0000-000000000001', 'IQD', '08:00', '17:00', now()),
('10000000-0000-0000-0000-000000000002', 'IQD', '07:30', '15:30', now()),
('10000000-0000-0000-0000-000000000003', 'IQD', '09:00', '18:00', now());

-- ---------------------------------------------------------------------------
-- رواتب — 3 أشهر لكل موظف
-- ---------------------------------------------------------------------------
INSERT INTO payroll (employee_id, company_id, base_salary, deductions, overtime_amount, allowances, net_salary, month, status)
SELECT
  e.id,
  e.company_id,
  e.salary,
  50,
  100,
  150,
  e.salary + 200,
  m.month_date,
  'paid'
FROM employees e
CROSS JOIN (
  VALUES
    (date '2025-02-01'), (date '2025-03-01'), (date '2025-04-01'), (date '2025-05-01'),
    (date '2025-06-01'), (date '2025-07-01'), (date '2025-08-01'), (date '2025-09-01'),
    (date '2025-10-01'), (date '2025-11-01'), (date '2025-12-01'), (date '2026-01-01')
) AS m(month_date);

-- إن فشل الإدراج لعدم وجود company_id أو allowances أو status، احذف الأعمدة غير الموجودة من SELECT أعلاه.

-- ---------------------------------------------------------------------------
-- حضور — 12 أسبوعاً لكل موظف
-- ---------------------------------------------------------------------------
INSERT INTO attendance (company_id, employee_id, device_id, check_in, check_out, status, duration, late_minutes, source, updated_at)
SELECT
  e.company_id,
  e.id,
  (SELECT bd.id FROM biometric_devices bd WHERE bd.company_id = e.company_id LIMIT 1),
  (date_trunc('day', now()) - ((gs.n * 7) || ' days')::interval + interval '8 hours')::timestamptz,
  (date_trunc('day', now()) - ((gs.n * 7) || ' days')::interval + interval '16 hours 30 minutes')::timestamptz,
  CASE WHEN (gs.n + hashtext(e.id::text)) % 10 = 0 THEN 'late' ELSE 'present' END,
  480,
  CASE WHEN (gs.n + hashtext(e.id::text)) % 10 = 0 THEN 15 ELSE 0 END,
  'manual',
  now()
FROM employees e
CROSS JOIN generate_series(0, 11) AS gs(n)
WHERE e.company_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003'
);

-- ---------------------------------------------------------------------------
-- سجلات حضور يومية (عيّنة 15 يوماً لثلاثة موظفين)
-- ---------------------------------------------------------------------------
INSERT INTO attendance_records (employee_id, company_id, date, check_in, check_out, total_hours, late_minutes, status)
SELECT
  e.id,
  e.company_id,
  d.day::date,
  (d.day + interval '8 hours')::timestamptz,
  (d.day + interval '16 hours 30 minutes')::timestamptz,
  8.25,
  0,
  'present'
FROM employees e
CROSS JOIN generate_series(current_date - 14, current_date, interval '1 day') AS d(day)
WHERE e.id IN (
  '30000000-0000-0000-0000-000000000001',
  '30000000-0000-0000-0000-000000000011',
  '30000000-0000-0000-0000-000000000021'
);

-- ---------------------------------------------------------------------------
-- إجازات، تقييم، مهام، توظيف، أصول، وثائق، سجلات خام
-- ---------------------------------------------------------------------------
INSERT INTO leave_requests (id, company_id, employee_id, start_date, end_date, reason, status, created_at) VALUES
('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '2026-02-01', '2026-02-03', 'إجازة عائلية', 'approved', now()),
('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000012', '2026-01-20', '2026-01-22', 'مراجعة طبية', 'pending', now()),
('70000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000022', '2026-03-10', '2026-03-12', 'دورة تدريبية', 'pending', now());

INSERT INTO performance_reviews (id, company_id, employee_id, score, notes, review_date, created_at) VALUES
('71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', 4.2, 'أداء ممتاز في المشاريع', '2025-12-15', now()),
('71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000013', 3.8, 'تحسين الالتزام بالوقت', '2025-12-20', now());

INSERT INTO tasks (id, company_id, title, description, assigned_to, due_date, status, priority) VALUES
('72000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'مراجعة عقود التوظيف', 'مراجعة نماذج العقود للربع الأول', '30000000-0000-0000-0000-000000000001', current_date + 5, 'in_progress', 'high'),
('72000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'تحديث سياسة الحضور', NULL, '30000000-0000-0000-0000-000000000002', current_date + 12, 'pending', 'medium'),
('72000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000002', 'صيانة دورية لخط الإنتاج', NULL, '30000000-0000-0000-0000-000000000014', current_date + 3, 'pending', 'high');

INSERT INTO jobs (id, company_id, title, department_id, type, location, description, salary_range_min, salary_range_max, status) VALUES
('73000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'مطور Full Stack', '20000000-0000-0000-0000-000000000002', 'full_time', 'بغداد', 'NestJS + واجهات ويب', 1200, 2000, 'open'),
('73000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'استشاري أعمال', '20000000-0000-0000-0000-000000000021', 'contract', 'أربيل', 'خبرة 3+ سنوات', 3500, 5000, 'open');

INSERT INTO candidates (id, job_id, full_name, email, phone, status, rating) VALUES
('74000000-0000-0000-0000-000000000001', '73000000-0000-0000-0000-000000000001', 'كريم صالح', 'karim.s@hr-demo.local', '+9647800000001', 'new', 4),
('74000000-0000-0000-0000-000000000002', '73000000-0000-0000-0000-000000000002', 'دانيا عادل', 'dania.a@hr-demo.local', '+9647500000002', 'new', 5);

INSERT INTO assets (id, company_id, employee_id, name, type, serial_number, purchase_date, value, status) VALUES
('75000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000005', 'لابتوب Dell', 'laptop', 'DL-2024-8891', '2024-06-01', 1200, 'assigned'),
('75000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', NULL, 'رافعة شوكية', 'vehicle', 'FL-7788', '2023-01-15', 25000, 'in_store');

INSERT INTO employee_documents (id, employee_id, title, file_url, expiry_date, is_verified) VALUES
('76000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'عقد عمل', '/uploads/demo/contract-ahmed.pdf', '2027-01-01', true),
('76000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000011', 'شهادة صحية', '/uploads/demo/health-yousif.pdf', '2026-08-01', false);

INSERT INTO raw_attendance_logs (company_id, device_id, biometric_user_id, timestamp, log_type, created_at) VALUES
('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'U-001001', now() - interval '2 days' + interval '8 hours', 'check_in', now()),
('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'U-001001', now() - interval '2 days' + interval '16 hours', 'check_out', now()),
('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'U-001002', now() - interval '1 day' + interval '8 hours 10 minutes', 'check_in', now()),
('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'U-001002', now() - interval '1 day' + interval '17 hours', 'check_out', now()),
('10000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000011', 'U-002001', now() - interval '3 days' + interval '7 hours 30 minutes', 'check_in', now()),
('10000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000011', 'U-002001', now() - interval '3 days' + interval '15 hours', 'check_out', now());

COMMIT;

-- =============================================================================
-- بعد إنشاء المستخدم في Supabase Auth — اربط الملف الشخصي (عدّل user_id)
-- يطابق supabase/schema.sql: id مستقل عن user_id
-- =============================================================================
-- INSERT INTO user_profiles (id, user_id, email, full_name, company_id, role, is_active)
-- VALUES (
--   gen_random_uuid(),
--   'ضع-uuid-من-auth.users-هنا',
--   'hr.rafideen@hr-demo.local',
--   'أحمد محمود',
--   '10000000-0000-0000-0000-000000000001',
--   'hr_manager',
--   true
-- );

NOTIFY pgrst, 'reload config';
