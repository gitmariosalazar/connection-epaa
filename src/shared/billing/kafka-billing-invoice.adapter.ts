import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ClientKafka, RpcException } from '@nestjs/microservices';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import {
  AttachInspectionOriginCommand,
  CreateInspectionBillingInvoiceCommand,
  InterfaceBillingInvoicePort,
} from '../../modules/inspection-invoice/domain/contracts/billing-invoice.port';
import { BillingInvoiceSummary } from '../../modules/inspection-invoice/domain/schemas/models/inspection-billing-context.model';
import { statusCode } from '../../settings/environments/status-code';
import {
  BillingTopicProvisioner,
  CONNECTION_BILLING_TOPIC_PROVISIONER,
} from './kafka-billing-topic-provisioner.service';

export const CONNECTION_BILLING_KAFKA_CLIENT =
  'CONNECTION_BILLING_KAFKA_CLIENT';

const BILLING_TOPIC = 'billing_topic';
const BILLING_REQUIRED_TOPICS: readonly string[] = [
  BILLING_TOPIC,
  `${BILLING_TOPIC}.reply`,
];
const BILLING_CREATE_INVOICE_PATTERN = 'billing.invoices.create';
const BILLING_ATTACH_ORIGIN_PATTERN = 'billing.invoices.attach-origin';
const BILLING_REQUEST_TIMEOUT_MS = 30000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class KafkaBillingInvoiceAdapter
  implements InterfaceBillingInvoicePort, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(KafkaBillingInvoiceAdapter.name);
  private topicsProvisioned = false;
  private responseSubscribed = false;
  private provisioningPromise: Promise<void> | null = null;

  constructor(
    @Inject(CONNECTION_BILLING_KAFKA_CLIENT)
    private readonly billingKafkaClient: ClientKafka,
    @Inject(CONNECTION_BILLING_TOPIC_PROVISIONER)
    private readonly topicProvisioner: BillingTopicProvisioner,
  ) {}

  public async onModuleInit(): Promise<void> {
    try {
      this.subscribeToBillingReplyOnce();
      await this.ensureTopicsReady();
      await this.billingKafkaClient.connect();
      this.logger.log(
        'Connection billing Kafka client connected (billing_topic + billing_topic.reply)',
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Deferred connection billing Kafka initialization (will retry on first request): ${message}`,
      );
      await this.billingKafkaClient.close().catch(() => undefined);
    }
  }

  public async onModuleDestroy(): Promise<void> {
    await this.billingKafkaClient.close().catch(() => undefined);
  }

  public async createInspectionBillingInvoice(
    command: CreateInspectionBillingInvoiceCommand,
  ): Promise<BillingInvoiceSummary> {
    try {
      const rawResponse = await this.dispatchCreateInvoice(command);
      return this.parseBillingInvoiceSummary(rawResponse);
    } catch (error: unknown) {
      if (this.isMissingTopicOrPartitionError(error)) {
        this.logger.warn(
          'Detected UNKNOWN_TOPIC_OR_PARTITION talking to billing_topic. Re-provisioning and retrying once.',
        );
        try {
          this.topicsProvisioned = false;
          await this.billingKafkaClient.close().catch(() => undefined);
          const retryResponse = await this.dispatchCreateInvoice(command);
          return this.parseBillingInvoiceSummary(retryResponse);
        } catch (retryError: unknown) {
          throw this.toRpcException(retryError);
        }
      }
      throw this.toRpcException(error);
    }
  }

  public async attachInspectionInvoiceOrigin(
    command: AttachInspectionOriginCommand,
  ): Promise<void> {
    await this.ensureTopicsReady();
    this.subscribeToBillingReplyOnce();
    await this.billingKafkaClient.connect();

    await firstValueFrom(
      this.billingKafkaClient
        .send<unknown>(BILLING_TOPIC, {
          pattern: BILLING_ATTACH_ORIGIN_PATTERN,
          data: command,
        })
        .pipe(timeout(BILLING_REQUEST_TIMEOUT_MS)),
    );
  }

  private async dispatchCreateInvoice(
    command: CreateInspectionBillingInvoiceCommand,
  ): Promise<unknown> {
    await this.ensureTopicsReady();
    this.subscribeToBillingReplyOnce();
    await this.billingKafkaClient.connect();

    return firstValueFrom(
      this.billingKafkaClient
        .send<unknown>(BILLING_TOPIC, {
          pattern: BILLING_CREATE_INVOICE_PATTERN,
          data: command,
        })
        .pipe(timeout(BILLING_REQUEST_TIMEOUT_MS)),
    );
  }

  private subscribeToBillingReplyOnce(): void {
    if (!this.responseSubscribed) {
      this.billingKafkaClient.subscribeToResponseOf(BILLING_TOPIC);
      this.responseSubscribed = true;
    }
  }

  private async ensureTopicsReady(): Promise<void> {
    if (this.topicsProvisioned) {
      return;
    }

    if (!this.provisioningPromise) {
      this.provisioningPromise = this.topicProvisioner
        .ensureTopics(BILLING_REQUIRED_TOPICS)
        .then(() => {
          this.topicsProvisioned = true;
        })
        .finally(() => {
          this.provisioningPromise = null;
        });
    }

    await this.provisioningPromise;
  }

  private parseBillingInvoiceSummary(
    rawResponse: unknown,
  ): BillingInvoiceSummary {
    if (!isRecord(rawResponse)) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Invalid response received from billing service',
      });
    }

    const invoiceId = Number(rawResponse.invoiceId);
    const invoiceUuid =
      typeof rawResponse.invoiceUuid === 'string'
        ? rawResponse.invoiceUuid
        : '';
    const invoiceNumber =
      typeof rawResponse.invoiceNumber === 'string'
        ? rawResponse.invoiceNumber
        : '';
    const subTotal = Number(rawResponse.subTotal ?? 0);
    const subtotalVat0 = Number(rawResponse.subtotalVat0 ?? 0);
    const subtotalVatTaxed = Number(rawResponse.subtotalVatTaxed ?? 0);
    const totalDiscount = Number(rawResponse.totalDiscount ?? 0);
    const vatAmount = Number(rawResponse.vatAmount ?? 0);
    const totalAmount = Number(rawResponse.totalAmount ?? 0);
    const invoiceStatus =
      typeof rawResponse.invoiceStatus === 'string'
        ? rawResponse.invoiceStatus
        : 'EMITIDA';
    const sriStatus =
      typeof rawResponse.sriStatus === 'string'
        ? rawResponse.sriStatus
        : 'PENDIENTE';
    const dueDate =
      typeof rawResponse.dueDate === 'string' ? rawResponse.dueDate : null;

    if (!Number.isFinite(invoiceId) || invoiceId <= 0 || !invoiceNumber) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message:
          'Billing service response is missing required invoice identifiers',
      });
    }

    return {
      invoiceId,
      invoiceUuid,
      invoiceNumber,
      subTotal: Number.isFinite(subTotal) ? subTotal : 0,
      subtotalVat0: Number.isFinite(subtotalVat0) ? subtotalVat0 : 0,
      subtotalVatTaxed: Number.isFinite(subtotalVatTaxed)
        ? subtotalVatTaxed
        : 0,
      totalDiscount: Number.isFinite(totalDiscount) ? totalDiscount : 0,
      vatAmount: Number.isFinite(vatAmount) ? vatAmount : 0,
      totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
      invoiceStatus,
      sriStatus,
      dueDate,
    };
  }

  private isMissingTopicOrPartitionError(error: unknown): boolean {
    if (isRecord(error)) {
      if (error.type === 'UNKNOWN_TOPIC_OR_PARTITION' || error.code === 3) {
        return true;
      }
      const message = typeof error.message === 'string' ? error.message : '';
      if (
        message.includes('UNKNOWN_TOPIC_OR_PARTITION') ||
        message.includes('This server does not host this topic-partition')
      ) {
        return true;
      }
    }

    if (error instanceof Error) {
      return (
        error.message.includes('UNKNOWN_TOPIC_OR_PARTITION') ||
        error.message.includes('This server does not host this topic-partition')
      );
    }

    return false;
  }

  private toRpcException(error: unknown): RpcException {
    if (error instanceof RpcException) {
      return error;
    }

    if (error instanceof TimeoutError) {
      return new RpcException({
        statusCode: statusCode.SERVICE_UNAVAILABLE,
        message:
          'Billing microservice did not respond in time while creating inspection invoice',
      });
    }

    if (
      isRecord(error) &&
      ('statusCode' in error || 'message' in error) &&
      !(error instanceof Error)
    ) {
      return new RpcException(error);
    }

    const message = error instanceof Error ? error.message : String(error);
    return new RpcException({
      statusCode: statusCode.INTERNAL_SERVER_ERROR,
      message: `Failed to create official billing invoice: ${message}`,
    });
  }
}
