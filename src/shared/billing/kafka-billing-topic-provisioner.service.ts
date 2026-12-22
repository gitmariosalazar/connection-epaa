import { Inject, Injectable, Logger } from '@nestjs/common';
import { Kafka, logLevel } from 'kafkajs';

export const CONNECTION_BILLING_KAFKA_CONFIG = Symbol(
  'CONNECTION_BILLING_KAFKA_CONFIG',
);

export interface ConnectionBillingKafkaConfig {
  readonly clientId: string;
  readonly brokers: readonly string[];
}

export interface BillingTopicProvisioner {
  ensureTopics(topics: readonly string[]): Promise<void>;
}

export const CONNECTION_BILLING_TOPIC_PROVISIONER = Symbol(
  'CONNECTION_BILLING_TOPIC_PROVISIONER',
);

@Injectable()
export class KafkaBillingTopicProvisionerService
  implements BillingTopicProvisioner
{
  private readonly logger = new Logger(
    KafkaBillingTopicProvisionerService.name,
  );
  private readonly maxRetries = 4;
  private readonly retryDelayMs = 1000;

  constructor(
    @Inject(CONNECTION_BILLING_KAFKA_CONFIG)
    private readonly config: ConnectionBillingKafkaConfig,
  ) {}

  public async ensureTopics(topics: readonly string[]): Promise<void> {
    if (topics.length === 0) {
      return;
    }

    const kafka = new Kafka({
      clientId: `${this.config.clientId}-admin`,
      brokers: [...this.config.brokers],
      logLevel: logLevel.WARN,
    });

    let lastError: unknown;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      const admin = kafka.admin();
      try {
        await admin.connect();
        const existingTopics = new Set(await admin.listTopics());
        const missingTopics = topics
          .filter((topic) => !existingTopics.has(topic))
          .map((topic) => ({
            topic,
            numPartitions: 1,
            replicationFactor: 1,
          }));

        if (missingTopics.length > 0) {
          await admin.createTopics({
            waitForLeaders: true,
            timeout: 15000,
            topics: missingTopics,
          });
          this.logger.log(
            `Provisioned billing topics: ${missingTopics.map((item) => item.topic).join(', ')}`,
          );
        }

        await admin.disconnect();
        return;
      } catch (error: unknown) {
        lastError = error;
        await admin.disconnect().catch(() => undefined);
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Attempt ${attempt}/${this.maxRetries} failed to ensure billing topics: ${message}`,
        );
        if (attempt < this.maxRetries) {
          await this.delay(this.retryDelayMs * attempt);
        }
      }
    }

    const finalMessage =
      lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(
      `Unable to provision billing Kafka topics after ${this.maxRetries} attempts: ${finalMessage}`,
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}
