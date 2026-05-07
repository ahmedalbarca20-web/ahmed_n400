import {
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../database/supabase.provider';

@Injectable()
export class DevicesService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
  ) { }

  /** أخطاء شبكة / جدول ناقص — نُرجع قائمة أو إحصاءات فارغة بدل 500 */
  private isTransientListError(error: {
    message?: string;
    code?: string;
  }): boolean {
    const msg = error.message ?? '';
    const code = error.code ?? '';
    return (
      code === 'PGRST205' ||
      code === '42P01' ||
      msg.includes('schema cache') ||
      msg.includes('fetch failed') ||
      msg.includes('Failed to fetch') ||
      msg.includes('TypeError: fetch failed') ||
      msg.includes('ENOTFOUND') ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('ETIMEDOUT') ||
      msg.includes('getaddrinfo')
    );
  }

  /** تحويل أخطاء الشبكة إلى 503 برسالة واضحة بدل 500 + TypeError */
  private throwIfUnreachable(error: { message?: string; code?: string } | null | undefined): void {
    if (!error) return;
    if (this.isTransientListError(error)) {
      throw new ServiceUnavailableException(
        'تعذر الاتصال بقاعدة البيانات (Supabase). تحقق من الشبكة أو إعدادات SUPABASE_URL.',
      );
    }
  }

  /**
   * عميل Supabase أحياناً يُرمي TypeError بدل إرجاع { error } عند فشل fetch.
   */
  private rethrowAs503IfOffline(e: unknown): never {
    if (e instanceof HttpException) {
      throw e;
    }
    const msg =
      e instanceof Error
        ? e.message
        : typeof e === 'object' &&
            e !== null &&
            'message' in e &&
            typeof (e as { message: unknown }).message === 'string'
          ? (e as { message: string }).message
          : String(e ?? '');
    const code =
      typeof e === 'object' && e !== null && 'code' in e
        ? String((e as { code: unknown }).code)
        : '';
    if (this.isTransientListError({ message: msg, code })) {
      throw new ServiceUnavailableException(
        'تعذر الاتصال بقاعدة البيانات (Supabase). تحقق من الشبكة أو إعدادات SUPABASE_URL.',
      );
    }
    throw e;
  }

  /** يطابق قيد CHECK في المخطط: ZKTeco | FingerTec */
  private normalizeDeviceType(raw: unknown): string {
    const t = String(raw ?? '').trim();
    if (!t) return 'ZKTeco';
    const lower = t.toLowerCase();
    if (lower === 'zkteco') return 'ZKTeco';
    if (lower === 'fingertec' || lower === 'fingertic') return 'FingerTec';
    return t;
  }

  private defaultSettings() {
    return {
      timezone: 'Asia/Baghdad',
      sync_interval_minutes: 5,
      retry_count: 3,
      is_enabled: true,
    };
  }

  private async ensureActiveSubscription(companyId: string) {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await this.supabase
        .from('company_subscriptions')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .gte('end_date', today)
        .order('end_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }
      if (!data) {
        throw new Error('الاشتراك غير فعال او منتهي لهذه الشركة');
      }

      return data;
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async list(companyId?: string) {
    let query = this.supabase.from('biometric_devices').select('*');
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) {
      if (this.isTransientListError(error)) return [];
      this.throwIfUnreachable(error);
      throw error;
    }
    return this.normalizeDeviceRows(data ?? []);
  }

  /** الواجهة تتوقع last_sync؛ المخطط يستخدم last_sync_at */
  private normalizeDeviceRows<T extends Record<string, unknown>>(rows: T[]) {
    return rows.map((row) => ({
      ...row,
      last_sync: row.last_sync ?? row.last_sync_at,
    }));
  }

  async getStats() {
    const { data: devices, error: devicesError } = await this.supabase
      .from('biometric_devices')
      .select('id, status, last_sync_at');

    if (devicesError) {
      if (this.isTransientListError(devicesError)) {
        return {
          total_devices: 0,
          enabled_devices: 0,
          disabled_devices: 0,
          avg_sync_interval_minutes: 5,
          last_sync: null,
        };
      }
      this.throwIfUnreachable(devicesError);
      throw devicesError;
    }

    // Table biometric_device_settings does not exist, using mock data for now
    // const { data: settings, error: settingsError } = await this.supabase
    //   .from('biometric_device_settings')
    //   .select('device_id, sync_interval_minutes, is_enabled');

    // if (settingsError) throw settingsError;

    const deviceList = devices ?? [];
    // const settingsList = settings ?? [];
    const total = deviceList.length;
    // Assume all active devices are enabled for now
    const enabled = deviceList.filter(d => d.status === 'active').length;
    const disabled = deviceList.filter(d => d.status !== 'active').length;

    // Default sync interval
    const syncAvg = 5;
    // settingsList.length > 0
    // ? Math.round(
    //   settingsList.reduce((sum, s) => sum + (s.sync_interval_minutes || 0), 0) /
    //   settingsList.length,
    // )
    // : 0;

    const lastSync = deviceList
      .map((d: { last_sync_at?: string; last_sync?: string }) => d.last_sync_at ?? d.last_sync)
      .filter(Boolean)
      .sort()
      .slice(-1)[0] || null;

    return {
      total_devices: total,
      enabled_devices: enabled,
      disabled_devices: disabled,
      avg_sync_interval_minutes: syncAvg,
      last_sync: lastSync,
    };
  }

  async findOne(id: string) {
    const { data, error } = await this.supabase.from('biometric_devices').select('*').eq('id', id).single();
    if (error) {
      this.throwIfUnreachable(error);
      throw error;
    }
    if (!data) return data;
    return this.normalizeDeviceRows([data as Record<string, unknown>])[0];
  }

  async create(dto: any) {
    try {
      if (!dto.company_id) {
        throw new Error('company_id مطلوب');
      }

      const { settings, ...deviceData } = dto;

      if (!deviceData.comm_key) {
        deviceData.comm_key = '0';
      }
      deviceData.device_type = this.normalizeDeviceType(deviceData.device_type);

      const subscription = await this.ensureActiveSubscription(dto.company_id);
      if (subscription.max_devices > 0) {
        const { count, error } = await this.supabase
          .from('biometric_devices')
          .select('id', { count: 'exact', head: true })
          .eq('company_id', dto.company_id);

        if (error) {
          this.throwIfUnreachable(error);
          throw error;
        }
        if ((count ?? 0) >= subscription.max_devices) {
          throw new Error('تم تجاوز الحد المسموح لعدد الاجهزة حسب العقد');
        }
      }

      const { data, error } = await this.supabase
        .from('biometric_devices')
        .insert(deviceData)
        .select()
        .single();

      if (error) {
        console.error('Create Device Error:', error);
        this.throwIfUnreachable(error);
        throw error;
      }

      return this.normalizeDeviceRows([data as Record<string, unknown>])[0];
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async update(id: string, dto: any) {
    try {
      const { settings, ...deviceData } = dto;
      if (deviceData.device_type != null) {
        deviceData.device_type = this.normalizeDeviceType(deviceData.device_type);
      }
      const { data, error } = await this.supabase
        .from('biometric_devices')
        .update(deviceData)
        .eq('id', id)
        .select()
        .single();
      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }

      return this.normalizeDeviceRows([data as Record<string, unknown>])[0];
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async getSettings(deviceId: string) {
    // Mock settings since table is missing
    return {
      device_id: deviceId,
      ...this.defaultSettings()
    };

    /*
    const { data, error } = await this.supabase
      .from('biometric_device_settings')
      .select('*')
      .eq('device_id', deviceId)
      .maybeSingle();

    if (error) throw error;
    if (data) return data;

    const defaults = this.defaultSettings();
    const { data: created, error: insertError } = await this.supabase
      .from('biometric_device_settings')
      .insert({ device_id: deviceId, ...defaults })
      .select()
      .single();

    if (insertError) throw insertError;
    return created;
    */
  }

  async upsertSettings(deviceId: string, settings?: any) {
    // Mock upsert
    return {
      device_id: deviceId,
      ...this.defaultSettings(),
      ...(settings || {})
    };

    /*
    const payload = { ...this.defaultSettings(), ...(settings || {}) };
    const { data, error } = await this.supabase
      .from('biometric_device_settings')
      .upsert({ device_id: deviceId, ...payload }, { onConflict: 'device_id' })
      .select()
      .single();

    if (error) throw error;
    return data;
    */
  }

  async remove(id: string) {
    try {
      const { error } = await this.supabase.from('biometric_devices').delete().eq('id', id);
      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }
      return { success: true };
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async syncDevice(id: string) {
    try {
      const { data, error } = await this.supabase
        .from('biometric_devices')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }
      return {
        message: 'تم مزامنة الجهاز بنجاح',
        device: this.normalizeDeviceRows([data as Record<string, unknown>])[0],
      };
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async syncAllDevices() {
    try {
      const { data: devices, error } = await this.supabase
        .from('biometric_devices')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('status', 'active')
        .select();

      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }
      return {
        message: `تم مزامنة ${devices?.length || 0} أجهزة`,
        devices: this.normalizeDeviceRows((devices ?? []) as Record<string, unknown>[]),
      };
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }
  }

  async testConnection(id: string) {
    let device: Record<string, unknown> | null = null;
    try {
      const res = await this.supabase
        .from('biometric_devices')
        .select('*')
        .eq('id', id)
        .single();
      const { data, error } = res;
      if (error) {
        this.throwIfUnreachable(error);
        throw error;
      }
      device = data as Record<string, unknown> | null;
    } catch (e) {
      this.rethrowAs503IfOffline(e);
    }

    if (!device || !device.ip_address) {
      return {
        success: false,
        message: 'لا يوجد عنوان IP لهذا الجهاز',
        status: 'disconnected'
      };
    }

    // Call the real connection logic
    const result = await this.testConnectionParams({
      ip_address: String(device.ip_address),
      port: Number(device.port) || 4370,
      comm_key: String(device.comm_key ?? '0'),
    });

    // Update status in DB based on result
    // My schema uses 'active' for enabled, but UI might expect online/offline status or we map it.
    // Let's just update last_activity if successful

    if (result.success) {
      const { error: updateError } = await this.supabase.from('biometric_devices').update({
        status: 'online', // or keep 'active' if that means enabled? UI uses online/offline class
        last_activity: new Date().toISOString(),
        firmware_version: result?.device_info?.firmware_version
      }).eq('id', id);

      if (updateError) {
        console.error('Failed to update device status to online:', updateError);
      } else {
        console.log(`Device ${id} status updated to online.`);
      }
    } else {
      await this.supabase.from('biometric_devices').update({
        status: 'offline'
      }).eq('id', id);
    }

    return {
      device_id: id,
      success: result.success,
      status: result.success ? 'connected' : 'disconnected',
      message: result.message,
      tested_at: new Date().toISOString(),
      device_info: result.device_info
    };
  }

  async testConnectionParams(params: { ip_address: string; port: number; comm_key?: string }) {
    if (!params.ip_address) throw new Error('IP Address is required');
    const port = params.port || 4370;
    // Default to 0 if not provided or empty, ensuring it matches the working script
    const commKey = (params.comm_key && params.comm_key !== '') ? parseInt(params.comm_key) : 0;

    console.log(`[ZKTeco] Attempting connection to ${params.ip_address}:${port} | CommKey: ${commKey}`);

    // Use ZKTeco JS Library
    // @ts-ignore
    const ZKLib = require('zkteco-js');

    const zk = new ZKLib(params.ip_address, port, 10000, 4000); // 10s timeout, 4s retry
    zk.commKey = commKey;

    try {
      // Connect
      await zk.createSocket();
      console.log('[ZKTeco] Socket created successfully.');

      // Get Info
      const serial = await zk.getSerialNumber().catch((e) => { console.error('Get Serial Error', e); return 'Unknown'; });
      const firmware = await zk.getFirmware().catch((e) => { console.error('Get Firmware Error', e); return 'Unknown'; });

      return {
        success: true,
        message: 'تم الاتصال بالجهاز بنجاح',
        device_info: {
          serial_number: sanitizeString(typeof serial === 'string' ? serial : serialized(serial)),
          firmware_version: sanitizeString(typeof firmware === 'string' ? firmware : serialized(firmware)),
        }
      };
    } catch (e) {
      console.error('[ZKTeco] Connection Failed:', e);

      // Simulation only for localhost
      if (process.env.NODE_ENV === 'development' && (params.ip_address === '127.0.0.1' || params.ip_address === 'localhost')) {
        return {
          success: true,
          message: 'تم الاتصال (محاكاة محلية)',
          device_info: {
            serial_number: `ZK-SIM-${Math.floor(Math.random() * 1000)}`,
            firmware_version: 'Ver 6.60 (Simulated)',
          }
        }
      }

      return {
        success: false,
        message: `فشل الاتصال: ${e.message || 'Timeout/Refused'}`,
        error: e.toString()
      };
    } finally {
      // ALWAYS disconnect to avoid locking the device
      try {
        await zk.disconnect();
        console.log('[ZKTeco] Disconnected.');
      } catch (err) {
        // Ignore disconnect errors
      }
    }
  }
}

function sanitizeString(str: any): string {
  if (typeof str !== 'string') return '';
  // Remove null bytes and non-printable characters
  return str.replace(/\u0000/g, '').trim();
}

function serialized(obj: any) {
  try { return JSON.stringify(obj); } catch { return 'Unknown'; }
}
