import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ZktecoService } from './zkteco.service';
import { DevicesService } from '../../devices/devices.service';

import { EmployeesService } from '../../employees/employees.service';

@Controller('biometric/zkteco')
export class ZktecoController {
    constructor(
        private readonly zktecoService: ZktecoService,
        private readonly devicesService: DevicesService,
        private readonly employeesService: EmployeesService,
    ) { }

    @Get('ping')
    ping() {
        return { message: 'zkteco controller is alive' };
    }

    @Get(':id/info')
    async getDeviceInfo(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.getDeviceInfo(device);
    }

    @Get(':id/attendance')
    async getAttendanceLogs(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.fetchAttendanceLogs(device);
    }

    @Get(':id/report')
    async generateReport(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.generateReport(device);
    }

    @Get(':id/users')
    async getUsers(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.getUsers(device);
    }

    @Post(':id/clear-attendance')
    async clearAttendance(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.clearAttendance(device);
    }

    @Post(':id/clear-all')
    async clearAllData(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.clearAllData(device);
    }

    @Post('sync')
    async syncDevices(@Body() body: { sourceId: string; targetId: string }) {
        const source = await this.devicesService.findOne(body.sourceId);
        const target = await this.devicesService.findOne(body.targetId);
        return this.zktecoService.syncUsers(source, target);
    }

    @Delete(':id/users/:uid')
    async deleteUser(@Param('id') id: string, @Param('uid') uid: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.deleteUserFromDevice(device, parseInt(uid));
    }

    @Post(':id/user-update/:uid')
    async updateDeviceUser(
        @Param('id') id: string,
        @Param('uid') uid: string,
        @Body() body: { name: string; userId: string; password?: string; role?: number; cardno?: number }
    ) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.uploadUser(device, {
            uid: parseInt(uid),
            ...body
        });
    }

    @Post(':id/user-enroll/:uid')
    async enrollToDatabase(@Param('id') id: string, @Param('uid') uid: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.enrollDeviceUserToDatabase(device, parseInt(uid));
    }

    @Post(':id/test')
    async testConnection(@Param('id') id: string) {
        const device = await this.devicesService.findOne(id);
        return this.zktecoService.getDeviceInfo(device);
    }
}
