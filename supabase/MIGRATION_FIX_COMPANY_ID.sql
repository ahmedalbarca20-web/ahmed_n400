-- ================================================================
-- MIGRATION: FIX MISSING company_id COLUMNS
-- ================================================================

DO $$
BEGIN
    -- 1. Fix ATTENDANCE table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='attendance' AND column_name='company_id') THEN
        ALTER TABLE public.attendance ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
        -- Set default company for existing records if any
        UPDATE public.attendance SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
    END IF;

    -- 2. Fix PAYROLL table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payroll' AND column_name='company_id') THEN
        ALTER TABLE public.payroll ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
        -- Set default company for existing records if any
        UPDATE public.payroll SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
    END IF;

    -- Ensure other payroll columns exist as expected by code
    ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS base_salary numeric;
    ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS deductions numeric DEFAULT 0;
    ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS overtime_amount numeric DEFAULT 0;
    ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS net_salary numeric;
    -- Handle basic_salary vs base_salary if needed
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payroll' AND column_name='basic_salary') 
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payroll' AND column_name='base_salary') THEN
        ALTER TABLE public.payroll RENAME COLUMN basic_salary TO base_salary;
    END IF;

    -- 3. Fix LEAVE_REQUESTS table
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='leave_requests' AND column_name='company_id') THEN
        ALTER TABLE public.leave_requests ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
        -- Set default company for existing records if any
        UPDATE public.leave_requests SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
    END IF;

    -- Handle 'leaves' vs 'leave_requests' (if the app switched names)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='leaves') 
       AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='leave_requests') THEN
        ALTER TABLE public.leaves RENAME TO leave_requests;
    END IF;

END $$;

-- 4. Reload PostgREST cache (Crucial!)
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
