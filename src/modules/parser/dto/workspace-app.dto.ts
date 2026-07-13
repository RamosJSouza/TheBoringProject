import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WORKSPACE_APP_STATUSES, TRANSLATION_STATUSES } from '@/database/schema/workspace-apps.schema';

export class UploadWorkspaceAppResponseDto {
  @ApiProperty({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'Workspace app ID created for this upload',
  })
  id: string;

  @ApiProperty({
    example: 'pending',
    enum: ['pending'],
    description: 'Initial parse status after enqueue',
  })
  status: 'pending';

  @ApiProperty({
    example: 'sales-model.xlsx',
    description: 'Original uploaded filename',
  })
  originalFilename: string;

  @ApiProperty({
    example: 'org-uuid/file-uuid.xlsx',
    description: 'Object key in the parser S3 bucket',
  })
  s3Key: string;
}

class InferredColumnDto {
  @ApiProperty({ example: 'amount' })
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'date', 'boolean'], example: 'number' })
  type: 'string' | 'number' | 'date' | 'boolean';
}

class InferredTableDto {
  @ApiProperty({ example: 'sales' })
  tableName: string;

  @ApiProperty({ type: [InferredColumnDto] })
  columns: InferredColumnDto[];

  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description: 'Sample data rows (column name → cell value)',
  })
  sampleData: Record<string, string | number | boolean | null>[];
}

class FormulaEntryDto {
  @ApiProperty({ example: 'Sheet1!B2' })
  cell: string;

  @ApiProperty({ example: 'SUM(A1:A10)' })
  rawExpression: string;

  @ApiProperty({ type: [String], example: ['Sheet1!A1', 'Sheet1!A2'] })
  dependencies: string[];
}

class ApplicationSchemaMetadataDto {
  @ApiProperty({ example: 'sales-model.xlsx' })
  originalFilename: string;

  @ApiProperty({ type: [String], example: ['Sheet1', 'Sheet2'] })
  sheetNames: string[];

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { SalesRange: 'Sheet1!A1:A100' },
  })
  namedRanges: Record<string, string>;

  @ApiPropertyOptional({
    example: false,
    description: 'True when formula/sample caps truncated the parse',
  })
  truncated?: boolean;
}

class ApplicationSchemaDataModelDto {
  @ApiProperty({ type: [InferredTableDto] })
  inferredTables: InferredTableDto[];
}

class ApplicationSchemaBusinessLogicDto {
  @ApiProperty({ type: [FormulaEntryDto] })
  formulas: FormulaEntryDto[];
}

export class ApplicationSchemaDto {
  @ApiProperty({ type: ApplicationSchemaMetadataDto })
  metadata: ApplicationSchemaMetadataDto;

  @ApiProperty({ type: ApplicationSchemaDataModelDto })
  dataModel: ApplicationSchemaDataModelDto;

  @ApiProperty({ type: ApplicationSchemaBusinessLogicDto })
  businessLogic: ApplicationSchemaBusinessLogicDto;
}

class ForeignKeyDto {
  @ApiProperty({ example: 'orders' })
  referencesTable: string;

  @ApiProperty({ example: 'id' })
  referencesColumn: string;
}

class GeneratedColumnDto {
  @ApiProperty({ example: 'order_id' })
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'uuid', 'json'] })
  tsType: 'string' | 'number' | 'boolean' | 'date' | 'uuid' | 'json';

  @ApiProperty()
  isPrimaryKey: boolean;

  @ApiProperty()
  isNullable: boolean;

  @ApiProperty()
  isIndexed: boolean;

  @ApiPropertyOptional({ type: ForeignKeyDto })
  foreignKey?: ForeignKeyDto;
}

class GeneratedIndexDto {
  @ApiProperty({ example: 'idx_orders_customer' })
  name: string;

  @ApiProperty({ type: [String], example: ['customer_id'] })
  columns: string[];

  @ApiProperty()
  unique: boolean;
}

class GeneratedTableDto {
  @ApiProperty({ example: 'orders' })
  name: string;

  @ApiProperty({ example: 'Orders' })
  sourceSheet: string;

  @ApiProperty({ type: [GeneratedColumnDto] })
  columns: GeneratedColumnDto[];

  @ApiProperty({ type: [GeneratedIndexDto] })
  indexes: GeneratedIndexDto[];
}

export class DataArchitectOutputDto {
  @ApiProperty({ type: [GeneratedTableDto] })
  tables: GeneratedTableDto[];
}

class FunctionParamDto {
  @ApiProperty({ example: 'ctx' })
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'Date', 'unknown', 'Ctx'] })
  tsType: 'string' | 'number' | 'boolean' | 'Date' | 'unknown' | 'Ctx';
}

class LogicTranslatorFunctionDto {
  @ApiProperty({ example: 'Sheet1!B2' })
  ruleId: string;

  @ApiProperty({ example: 'calc_Sheet1_B2' })
  name: string;

  @ApiProperty({ example: 'export const calc_Sheet1_B2 = (ctx: Ctx) => ctx.amount * 1.1;' })
  code: string;

  @ApiProperty({ type: [FunctionParamDto] })
  inputParameters: FunctionParamDto[];

  @ApiProperty({ type: [String], example: ['Sheet1!A1'] })
  dependsOn: string[];
}

export class LogicTranslatorOutputDto {
  @ApiProperty({ type: [LogicTranslatorFunctionDto] })
  functions: LogicTranslatorFunctionDto[];
}

export class WorkspaceAppResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  id: string;

  @ApiProperty({ example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  organizationId: string;

  @ApiProperty({ example: 'sales-model.xlsx' })
  originalFilename: string;

  @ApiProperty({ example: 'my-parser-bucket' })
  s3Bucket: string;

  @ApiProperty({ example: 'org-uuid/file-uuid.xlsx' })
  s3Key: string;

  @ApiProperty({
    enum: WORKSPACE_APP_STATUSES,
    example: 'completed',
    description: 'Spreadsheet parse pipeline status',
  })
  status: (typeof WORKSPACE_APP_STATUSES)[number];

  @ApiPropertyOptional({
    description: 'Parsed ApplicationSchema AST (metadata, dataModel, businessLogic). Null until parse completes.',
    type: ApplicationSchemaDto,
    nullable: true,
  })
  schemaAst: ApplicationSchemaDto | null;

  @ApiPropertyOptional({
    description: 'Data Architect output (relational schema). Null until translation completes.',
    type: DataArchitectOutputDto,
    nullable: true,
  })
  generatedSchema: DataArchitectOutputDto | null;

  @ApiPropertyOptional({
    description: 'Logic Translator output (pure TS functions). Null until translation completes.',
    type: LogicTranslatorOutputDto,
    nullable: true,
  })
  generatedFunctions: LogicTranslatorOutputDto | null;

  @ApiProperty({
    enum: TRANSLATION_STATUSES,
    example: 'not_started',
    description: 'AI translation pipeline status (triggered after parse completes)',
  })
  translationStatus: (typeof TRANSLATION_STATUSES)[number];

  @ApiPropertyOptional({
    example: null,
    nullable: true,
    description: 'Translation pipeline error message when translationStatus is failed',
  })
  translationError: string | null;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
    description: 'Parse pipeline error message when status is failed',
  })
  errorMessage: string | null;

  @ApiPropertyOptional({
    example: 'c3d4e5f6-a7b8-9012-cdef-123456789012',
    nullable: true,
  })
  correlationId: string | null;

  @ApiPropertyOptional({
    example: 'd4e5f6a7-b8c9-0123-def0-234567890123',
    nullable: true,
  })
  createdById: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiPropertyOptional({ nullable: true })
  parsedAt: Date | null;

  @ApiPropertyOptional({ nullable: true })
  translatedAt: Date | null;
}
