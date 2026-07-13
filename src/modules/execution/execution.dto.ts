import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsString } from 'class-validator';

export class ExecuteRuleRequestDto {
  @ApiProperty({ example: 'Sheet1!A1' })
  @IsString()
  ruleId!: string;

  @ApiProperty({ example: { values: [1, 2, 3] } })
  @IsObject()
  inputs!: Record<string, unknown>;
}

export class ExecuteRuleResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiPropertyOptional()
  result?: unknown;

  @ApiPropertyOptional()
  errorCode?: string;

  @ApiPropertyOptional()
  errorMessage?: string;

  @ApiProperty()
  executionTimeMs!: number;
}
