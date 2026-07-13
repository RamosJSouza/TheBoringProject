import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PARSER_QUEUE } from './parser.constants';
import { ParserProducer } from './producers/parser.producer';
import { ParserProcessor } from './workers/parser.processor';
import { ParserModule } from './parser.module';

@Global()
@Module({
  imports: [ParserModule, BullModule.registerQueue({ name: PARSER_QUEUE })],
  providers: [ParserProducer, ParserProcessor],
  exports: [ParserProducer, ParserModule],
})
export class ParserQueueModule {}
