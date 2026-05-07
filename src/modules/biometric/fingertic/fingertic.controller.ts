import { Body, Controller, Delete, Get, Headers, Param, Post } from '@nestjs/common';
import { FingerticService } from './fingertic.service';
import { DevicesService } from '../../devices/devices.service';

@Controller('biometric/fingertic')
export class FingerticController {
  constructor(
    private readonly fingerticService: FingerticService,
    private readonly devicesService: DevicesService,
  ) { }

  @Post('webhook')
  async handleWebhook(
    @Headers('x-device-token') deviceToken: string,
    @Body() payload: unknown,
  ) {
    return this.fingerticService.handleWebhook(deviceToken, payload);
  }

  @Get(':id/info')
  async getInfo(@Param('id') id: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.getDeviceInfo(device);
  }

  @Get(':id/users')
  async getUsers(@Param('id') id: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.getUsers(device);
  }

  @Get(':id/report')
  async getReport(@Param('id') id: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.pullAttendanceLogs(device);
  }

  @Delete(':id/users/:userId')
  async deleteUser(@Param('id') id: string, @Param('userId') userId: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.deleteUser(device, userId);
  }

  @Post(':id/user-update/:uid')
  async updateUser(
    @Param('id') id: string,
    @Param('uid') uid: string,
    @Body() body: any
  ) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.updateUser(device, uid, body);
  }

  @Post(':id/clear-attendance')
  async clearAttendance(@Param('id') id: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.clearAttendance(device);
  }

  @Post(':id/user-enroll/:uid')
  async enrollUser(@Param('id') id: string, @Param('uid') uid: string) {
    const device = await this.devicesService.findOne(id);
    return this.fingerticService.enrollUserToDatabase(device, uid);
  }
}
