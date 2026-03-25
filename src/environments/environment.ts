import { secrets } from './environment.secrets';

export const environment = {
  metalsApiKey: secrets.metalsApiKey?.trim() ?? ''
};
