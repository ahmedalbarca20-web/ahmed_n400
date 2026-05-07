import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider';
import { AttendanceService } from '../../attendance/attendance.service';
import { EmployeesService } from '../../employees/employees.service';
import { FingerticWebhook } from './fingertic.webhook';
import { RawAttendanceLog } from '../../common/types';

@Injectable()
export class FingerticService {
  private readonly logger = new Logger(FingerticService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly attendanceService: AttendanceService,
    private readonly employeesService: EmployeesService,
    private readonly webhook: FingerticWebhook,
  ) { }

  async handleWebhook(deviceToken: string, payload: unknown) {
    if (!deviceToken) {
      throw new UnauthorizedException('Missing device token');
    }

    const device = await this.resolveDevice(deviceToken);
    const logs = this.webhook.parseAttendanceEvents(payload);

    await this.attendanceService.saveRawLogs(device.company_id, device.id, logs);
    await this.attendanceService.processRawLogs(device.company_id, logs);

    return { received: logs.length };
  }

  private async resolveDevice(deviceToken: string) {
    const { data, error } = await this.supabase
      .from('biometric_devices')
      .select('*')
      .eq('device_token', deviceToken)
      .single();

    if (error || !data) {
      throw new UnauthorizedException('Invalid device token');
    }

    return data;
  }

  /**
   * Manual pull logic for FingerTec devices.
   * If the device supports the standard ZK protocol, this could be implemented 
   * similarly to ZktecoService. For now, it handles the structure.
   */
  async pullAttendanceLogs(device: any): Promise<RawAttendanceLog[]> {
    this.logger.log(`Pulling logs for FingerTec device: ${device.id}`);
    // FingerTec usually pushes data via webhooks.
    // If there's a specific API to pull from, implement it here.
    return [];
  }

  async getDeviceInfo(device: any) {
    // Placeholder or API call to Fingertic cloud
    return {
      serial: device.serial_number || 'FT-SCANNER',
      firmware: 'V1.0.0 (Cloud)',
      time: new Date().toISOString(),
      stats: { userCounts: 0, logCounts: 0 }
    };
  }

  async getUsers(device: any) {
    // Placeholder: Fetch users from cloud or device
    return [];
  }

  async deleteUser(device: any, userId: string) {
    // Placeholder: Delete user from device/cloud
    this.logger.log(`Deleting user ${userId} from FingerTec device ${device.id}`);
    return { success: true };
  }

  async updateUser(device: any, uid: string, data: any) {
    this.logger.log(`Updating user ${uid} on FingerTec device ${device.id} with data:`, data);

    // In Fingertic (Cloud), updates usually happen via their Cloud API.
    // Here we update the HR database to keep names in sync
    try {
      const { data: employees } = await this.supabase
        .from('employees')
        .select('id')
        .eq('company_id', device.company_id)
        .eq('biometric_id', String(data.userId || uid));

      if (employees && employees.length > 0) {
        await this.employeesService.update(employees[0].id, {
          full_name: data.name
        });
      }
    } catch (dbErr) {
      this.logger.warn(`Fingertic name sync failed: ${dbErr.message}`);
    }

    return { success: true };
  }

  async clearAttendance(device: any) {
    // Placeholder: Clear logs from device/cloud
    this.logger.log(`Clearing attendance logs for FingerTec device ${device.id}`);
    return { success: true };
  }

  async enrollUserToDatabase(device: any, uid: string) {
    // Placeholder logic for FingerTec user enrollment
    this.logger.log(`Enrolling FingerTec user ${uid} from device ${device.id}`);

    // In a real scenario, we'd fetch the user info from the device first
    // Since FingerTec usually pushes, we might already have the info or we fetch from cloud

    return { success: true, message: 'User enrolled (Placeholder)' };
  }
}
