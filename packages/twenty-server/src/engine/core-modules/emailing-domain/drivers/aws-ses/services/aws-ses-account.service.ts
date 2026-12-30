import { Injectable } from '@nestjs/common';

import { AwsSesClientProvider } from 'src/engine/core-modules/emailing-domain/drivers/aws-ses/providers/aws-ses-client.provider';

type AwsSesAccountState = {
  isProductionAccessEnabled: boolean;
};

@Injectable()
export class AwsSesAccountService {
  constructor(private readonly awsSesClientProvider: AwsSesClientProvider) {}

  async getAccountState(): Promise<AwsSesAccountState> {
    const { GetAccountCommand } =
      require('@aws-sdk/client-sesv2') as typeof import('@aws-sdk/client-sesv2');

    const account = await this.awsSesClientProvider
      .getSESClient()
      .send(new GetAccountCommand({}));

    return {
      isProductionAccessEnabled: account.ProductionAccessEnabled ?? false,
    };
  }
}
