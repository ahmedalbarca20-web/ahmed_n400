-- ================================================================
-- FINAL FULL SYSTEM FIX (Execute in Supabase SQL Editor)
-- ================================================================

-- 1. Ensure all tables have company_id and other required columns
DO $$ 
BEGIN
    -- Attendance
    ALTER TABLE IF EXISTS public.attendance ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
    ALTER TABLE IF EXISTS public.attendance ADD COLUMN IF NOT EXISTS source text DEFAULT 'manual';
    ALTER TABLE IF EXISTS public.attendance ADD COLUMN IF NOT EXISTS notes text;
    ALTER TABLE IF EXISTS public.attendance ADD COLUMN IF NOT EXISTS late_minutes integer DEFAULT 0;

    -- Attendance Records
    ALTER TABLE IF EXISTS public.attendance_records ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;

    -- Payroll
    ALTER TABLE IF EXISTS public.payroll ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
    ALTER TABLE IF EXISTS public.payroll ADD COLUMN IF NOT EXISTS base_salary numeric;
    ALTER TABLE IF EXISTS public.payroll ADD COLUMN IF NOT EXISTS allowances numeric DEFAULT 0;
    ALTER TABLE IF EXISTS public.payroll ADD COLUMN IF NOT EXISTS net_salary numeric;
    ALTER TABLE IF EXISTS public.payroll ADD COLUMN IF NOT EXISTS month text;
    
    -- Rename if basic_salary exists
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payroll' AND column_name='basic_salary') THEN
        ALTER TABLE public.payroll RENAME COLUMN basic_salary TO base_salary;
    END IF;

    -- Leaves / Leave Requests
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='leave_requests') AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='leaves') THEN
        ALTER TABLE public.leaves RENAME TO leave_requests;
    END IF;
    
    ALTER TABLE IF EXISTS public.leave_requests ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
END $$;

-- 2. Repair Data (Assign existing records to default company)
UPDATE public.attendance SET company_id = (SELECT id FROM public.companies LIMIT 1) WHERE company_id IS NULL;
UPDATE public.payroll SET company_id = (SELECT id FROM public.companies LIMIT 1) WHERE company_id IS NULL;
UPDATE public.leave_requests SET company_id = (SELECT id FROM public.companies LIMIT 1) WHERE company_id IS NULL;

-- 3. Reset RLS to be fully permissive for development (Fixes PGRST204/PGRST205)
ALTER TABLE public.attendance DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests DISABLE ROW LEVEL SECURITY;

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Access" ON public.attendance;
CREATE POLICY "Public Access" ON public.attendance FOR ALL USING (true);

DROP POLICY IF EXISTS "Public Access" ON public.attendance_records;
CREATE POLICY "Public Access" ON public.attendance_records FOR ALL USING (true);

DROP POLICY IF EXISTS "Public Access" ON public.payroll;
CREATE POLICY "Public Access" ON public.payroll FOR ALL USING (true);

DROP POLICY IF EXISTS "Public Access" ON public.leave_requests;
CREATE POLICY "Public Access" ON public.leave_requests FOR ALL USING (true);

-- 4. CRITICAL: Force POSTGREST Reload
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
