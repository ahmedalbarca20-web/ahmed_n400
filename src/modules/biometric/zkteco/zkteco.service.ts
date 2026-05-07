import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider';
import { DeviceConnectionInfo, RawAttendanceLog } from '../../common/types';
// @ts-ignore
import ZKLib from 'zkteco-js';

import { EmployeesService } from '../../employees/employees.service';

@Injectable()
export class ZktecoService {
  private readonly logger = new Logger(ZktecoService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly configService: ConfigService,
    private readonly employeesService: EmployeesService,
  ) { }

  private async createZkInstance(device: any) {
    const ip = device.ip_address || device.ipAddress;
    const port = Number(device.port) || 4370;
    const timeout = 20000; // Increased to 20s
    // @ts-ignore
    const zk = new ZKLib(ip, port, timeout, 4000);
    // Use commKey from device if available, check both naming conventions
    const commKey = device.comm_key || device.commKey || 0;
    // @ts-ignore
    zk.commKey = parseInt(commKey) || 0;
    return zk;
  }

  async getDeviceInfo(device: any) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      const serial = await zk.getSerialNumber();
      const firmware = await zk.getFirmware();
      const time = await zk.getTime();
      const stats = await zk.getInfo();

      return {
        serial: this.sanitizeString(serial),
        firmware: this.sanitizeString(firmware),
        time: time,
        stats: stats,
      };
    } catch (error) {
      this.logger.error(`Failed to get device info for ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async fetchAttendanceLogs(device: any) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      const logs = await zk.getAttendances();

      const mappedLogs = logs.data.map((log: any) => ({
        ...log,
        verification_mode: this.getVerificationMode(log.type),
      }));

      return mappedLogs;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to fetch logs for ${device.ip_address}: ${msg}`, error?.stack);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async getUsers(device: any) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      const users = await zk.getUsers();
      return users.data;
    } catch (error) {
      this.logger.error(`Failed to get users for ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async uploadUser(device: any, user: { uid: number; userId: string; name: string; password?: string; role?: number; cardno?: number }) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      await zk.setUser(
        user.uid,
        user.userId,
        user.name,
        user.password || '',
        user.role || 0,
        user.cardno || 0
      );

      // Link to Database: Update name and role if matching employee exists
      try {
        const { data: employees } = await this.supabase
          .from('employees')
          .select('id')
          .eq('company_id', device.company_id)
          .eq('biometric_id', String(user.userId));

        if (employees && employees.length > 0) {
          await this.employeesService.update(employees[0].id, {
            full_name: user.name,
            role: user.role === 14 ? 'admin' : undefined // Basic role mapping
          });
        }
      } catch (dbErr) {
        this.logger.warn(`Biometric update successful but DB name sync failed: ${dbErr.message}`);
      }

      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to upload user ${user.userId} to ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async clearAttendance(device: any) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      await zk.clearAttendanceLog();
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to clear logs for ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async clearAllData(device: any) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      await zk.clearData();
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to clear all data for ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async syncUsers(sourceDevice: any, targetDevice: any, options: { syncTemplates?: boolean } = {}) {
    this.logger.log(`Syncing users from ${sourceDevice.ip_address} to ${targetDevice.ip_address}`);
    const users = await this.getUsers(sourceDevice);

    let successCount = 0;
    let failCount = 0;

    for (const user of users) {
      try {
        await this.uploadUser(targetDevice, {
          uid: user.uid,
          userId: user.userId,
          name: user.name,
          password: user.password,
          role: user.role,
          cardno: user.cardno
        });
        successCount++;
      } catch (err) {
        failCount++;
      }
    }

    return {
      message: `Completed sync: ${successCount} succeeded, ${failCount} failed`,
      total: users.length,
      successCount,
      failCount
    };
  }

  async enrollDeviceUserToDatabase(device: any, uid: number) {
    const users = await this.getUsers(device);
    const user = users.find((u: any) => u.uid === uid);

    if (!user) {
      throw new Error(`User with UID ${uid} not found on device`);
    }

    // Check if employee already exists in DB
    const employees = await this.employeesService.list(device.company_id);
    const existing = employees.find((e: any) => e.biometric_id === String(user.userId));

    if (existing) {
      // Update existing
      return this.employeesService.update(existing.id, {
        full_name: user.name,
        role: user.role === 14 ? 'admin' : 'employee'
      });
    } else {
      // Create new
      return this.employeesService.create({
        company_id: device.company_id,
        full_name: user.name,
        biometric_id: String(user.userId),
        status: 'active',
        role: user.role === 14 ? 'admin' : 'employee'
      });
    }
  }

  async deleteUserFromDevice(device: any, uid: number) {
    const zk = await this.createZkInstance(device);
    try {
      await zk.createSocket();
      await zk.deleteUser(uid);
      return { success: true, message: `User ${uid} deleted successfully` };
    } catch (error) {
      this.logger.error(`Failed to delete user ${uid} from ${device.ip_address}: ${error.message}`);
      throw error;
    } finally {
      try { await zk.disconnect(); } catch (e) { }
    }
  }

  async generateReport(device: any) {
    const logs = await this.fetchAttendanceLogs(device);
    const users = await this.getUsers(device);

    const userMap = new Map();
    users.forEach((u: any) => userMap.set(u.userId, u));

    return logs.map((log: any) => {
      const user = userMap.get(log.user_id);
      return {
        userId: log.user_id,
        userName: user ? user.name : 'Unknown',
        time: log.record_time,
        method: log.verification_mode,
        state: log.state === 0 ? 'Check-In' : 'Check-Out'
      };
    });
  }

  private getVerificationMode(type: number): string {
    const modes: Record<number, string> = {
      0: 'Password/PIN',
      1: 'Fingerprint',
      2: 'Card',
      3: 'Finger+Password',
      4: 'Finger+Card',
      10: 'Face',
      15: 'Face',
      20: 'Face+Finger',
      25: 'Palm',
    };
    return modes[type] || `Unknown (${type})`;
  }

  async pullAttendanceLogs(device: any): Promise<RawAttendanceLog[]> {
    const logs = await this.fetchAttendanceLogs(device);
    return logs.map((log: any) => ({
      biometricUserId: log.user_id,
      timestamp: log.record_time,
      logType: log.state === 0 ? 'check_in' : 'check_out',
    }));
  }

  private sanitizeString(str: any): string {
    if (typeof str !== 'string') return String(str);
    return str.replace(/\u0000/g, '').trim();
  }
}
