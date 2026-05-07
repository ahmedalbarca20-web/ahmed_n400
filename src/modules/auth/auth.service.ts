import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign } from 'jsonwebtoken';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../database/supabase.provider';

function isAuthNetworkError(message?: string): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('fetch failed') ||
    m.includes('failed to fetch') ||
    m.includes('network') ||
    m.includes('enotfound') ||
    m.includes('econnrefused') ||
    m.includes('getaddrinfo') ||
    m.includes('name not resolved')
  );
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly configService: ConfigService,
  ) {}

  private devBypassEnabled(): boolean {
    if (process.env.NODE_ENV === 'production') return false;
    const fromConfig = this.configService.get<boolean | undefined>(
      'auth.devBypass',
    );
    if (fromConfig === true) return true;
    return process.env.AUTH_DEV_BYPASS === 'true';
  }

  private getDevEmail(): string {
    return (
      this.configService.get<string>('auth.devEmail') ??
      process.env.AUTH_DEV_EMAIL ??
      'superadmin@hr-demo.local'
    );
  }

  private getDevPassword(): string {
    return (
      this.configService.get<string>('auth.devPassword') ??
      process.env.AUTH_DEV_PASSWORD ??
      'LocalHr#2026!Alpha'
    );
  }

  private getDevJwtSecret(): string {
    return (
      this.configService.get<string>('auth.devJwtSecret') ??
      process.env.AUTH_DEV_JWT_SECRET ??
      'local-dev-insecure-secret'
    );
  }

  private matchesDevLogin(email: string, password: string): boolean {
    const devEmail = this.getDevEmail().trim().toLowerCase();
    const devPassword = this.getDevPassword();
    const normEmail = (email || '').trim().toLowerCase();
    return normEmail === devEmail && password === devPassword;
  }

  private issueDevSession(devEmail: string) {
    const secret = this.getDevJwtSecret();
    const access_token = sign(
      {
        sub: '00000000-0000-0000-0000-000000000099',
        email: devEmail,
        aud: 'authenticated',
        role: 'authenticated',
        user_metadata: {
          role: 'super_admin',
          email: devEmail,
          full_name: 'Dev Super Admin',
        },
      },
      secret,
      { expiresIn: '7d' },
    );
    return {
      access_token,
      user: {
        id: '00000000-0000-0000-0000-000000000099',
        email: devEmail,
        role: 'super_admin',
        company_id: null,
        full_name: 'Dev Super Admin',
      },
    };
  }

  async login(email: string, password: string) {
    const isProd = process.env.NODE_ENV === 'production';

    if (!isProd && this.devBypassEnabled() && this.matchesDevLogin(email, password)) {
      return this.issueDevSession(this.getDevEmail().trim());
    }

    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      const msg = error?.message || '';
      if (
        !isProd &&
        this.devBypassEnabled() &&
        isAuthNetworkError(msg) &&
        this.matchesDevLogin(email, password)
      ) {
        return this.issueDevSession(this.getDevEmail().trim());
      }
      if (isAuthNetworkError(msg)) {
        throw new UnauthorizedException(
          'تعذر الاتصال بخادم المصادقة (شبكة أو DNS). للتطوير المحلي: AUTH_DEV_BYPASS=true وبيانات من DEMO_CREDENTIALS.md',
        );
      }
      throw new UnauthorizedException(msg || 'بيانات الدخول غير صحيحة');
    }

    return {
      access_token: data.session.access_token,
      user: {
        id: data.user?.id,
        email: data.user?.email,
        role:
          data.user?.user_metadata?.role ||
          data.user?.app_metadata?.role ||
          'employee',
        company_id:
          data.user?.user_metadata?.company_id ||
          data.user?.app_metadata?.company_id ||
          null,
        full_name:
          data.user?.user_metadata?.full_name ||
          data.user?.email ||
          '',
      },
    };
  }

  async getProfile(userId: string) {
    const { data, error } = await this.supabase
      .from('user_profiles')
      .select('*, companies(name)')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  async refreshToken(refreshToken: string) {
    const { data, error } = await this.supabase.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session) {
      throw new UnauthorizedException('انتهت صلاحية الجلسة');
    }

    return {
      access_token: data.session.access_token,
    };
  }
}
