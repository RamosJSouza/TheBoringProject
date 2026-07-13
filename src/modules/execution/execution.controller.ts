import { Body, Controller, ForbiddenException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '@/auth/strategy/jwt-auth.guard';
import { TenantGuard } from '@/tenant/tenant.guard';
import { RequireTenant } from '@/tenant/require-tenant.decorator';
import { RequestContext } from '@/logger/request-context';
import { ExecutionClientService } from './execution-client.service';
import { ExecuteRuleRequestDto, ExecuteRuleResponseDto } from './execution.dto';

@ApiTags('Execution')
@ApiBearerAuth()
@Controller('workspace-apps')
@UseGuards(JwtAuthGuard, TenantGuard)
@RequireTenant()
export class ExecutionController {
  constructor(private readonly client: ExecutionClientService) {}

  @Post(':id/execute')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Execute a generated rule in the QuickJS sandbox' })
  @ApiParam({ name: 'id', description: 'Workspace app UUID' })
  @ApiBody({ type: ExecuteRuleRequestDto })
  @ApiOkResponse({ type: ExecuteRuleResponseDto })
  async execute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExecuteRuleRequestDto,
  ): Promise<ExecuteRuleResponseDto> {
    const organizationId = RequestContext.getOrganizationId();
    if (!organizationId) throw new ForbiddenException('Tenant organization is required');

    const result = await this.client.executeRule(organizationId, id, body.ruleId, body.inputs);

    if (result.success === false) {
      return {
        success: false,
        errorCode: result.errorCode,
        errorMessage: this.safeMessage(result.errorCode, result.errorMessage),
        executionTimeMs: result.executionTimeMs,
      };
    }

    return { success: true, result: result.result, executionTimeMs: result.executionTimeMs };
  }

  private safeMessage(code: string, message: string): string {
    switch (code) {
      case 'TIMEOUT':
        return 'Execution timed out';
      case 'MEMORY':
        return 'Execution exceeded memory limit';
      case 'INTERNAL':
      case 'RPC_ERROR':
        return 'Execution failed';
      default:
        return message;
    }
  }
}
