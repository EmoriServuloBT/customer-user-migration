export interface JwtUser {
  id_jwt_usuario: number;
  numClienteContrato: string | null;
  numCliente: string | null;
  usuario: string;
  password: string;
  fecNacimiento: string | null;
  activo: boolean;
  email: string | null;
  nombre: string | null;
  apellido: string | null;
}

export interface AccountFindData {
  idCliente: number;
  customerId: string;
  agreementNum: string;
}

export interface CustomerProfileData {
  customerId: string | null;
  firstname: string;
  lastname: string;
  rfc: string | null;
  cellphone: string | null;
  email: string | null;
  address: string | null;
  customerStatus: string | null;
}

export interface CognitoAttributes extends Record<string, string> {
  'custom:username': string;
  'custom:customerId': string;
  'custom:agreement_number': string;
  'custom:birth_date': string;
  'custom:terms_accepted': string;
  'custom:privacy_accepted': string;
  email_verified: string;
}
