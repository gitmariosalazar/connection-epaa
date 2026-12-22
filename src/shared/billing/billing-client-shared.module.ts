import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { BILLING_INVOICE_PORT } from '../../modules/inspection-invoice/domain/contracts/billing-invoice.port';
import { environments } from '../../settings/environments/environments';
import {
  CONNECTION_BILLING_KAFKA_CLIENT,
  KafkaBillingInvoiceAdapter,
} from './kafka-billing-invoice.adapter';
import {
  CONNECTION_BILLING_KAFKA_CONFIG,
  CONNECTION_BILLING_TOPIC_PROVISIONER,
  KafkaBillingTopicProvisionerService,
} from './kafka-billing-topic-provisioner.service';

const CONNECTION_BILLING_CLIENT_ID = 'connection-billing-client';
const CONNECTION_BILLING_GROUP_ID = 'connection-billing-reply-group';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: CONNECTION_BILLING_KAFKA_CLIENT,
        transport: Transport.KAFKA,
        options: {
          client: {
            brokers: [environments.KAFKA_BROKER_URL],
            clientId: CONNECTION_BILLING_CLIENT_ID,
            retry: { retries: 25, initialRetryTime: 1000 },
          },
          consumer: {
            groupId: CONNECTION_BILLING_GROUP_ID,
            allowAutoTopicCreation: true,
            sessionTimeout: 60000,
            heartbeatInterval: 5000,
            rebalanceTimeout: 120000,
          },
          producer: {
            allowAutoTopicCreation: true,
          },
          subscribe: {
            fromBeginning: false,
          },
        },
      },
    ]),
  ],
  providers: [
    {
      provide: CONNECTION_BILLING_KAFKA_CONFIG,
      useValue: {
        clientId: CONNECTION_BILLING_CLIENT_ID,
        brokers: [environments.KAFKA_BROKER_URL],
      },
    },
    {
      provide: CONNECTION_BILLING_TOPIC_PROVISIONER,
      useClass: KafkaBillingTopicProvisionerService,
    },
    {
      provide: BILLING_INVOICE_PORT,
      useClass: KafkaBillingInvoiceAdapter,
    },
  ],
  exports: [BILLING_INVOICE_PORT],
})
export class BillingClientSharedModule {}
