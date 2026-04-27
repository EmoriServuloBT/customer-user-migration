export interface JwtUser {
  id_jwt_usuario: number;
  numClienteContrato: string | null;
  numCliente: string | null;
  usuario: string;
  password: string;
  fecNacimiento: string | null;
  activo: boolean;
  aceptoTermino: boolean;
  aceptoPrivacidad: boolean;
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
  customerId:     string | null;
  firstName:      string | null;
  lastName:       string | null;
  rfc:            string | null;
  cellphone:      string | null;
  email:          string | null;
  address:        string | null;
  customerStatus: string | null;
}

export interface CognitoAttributes extends Record<string, string> {
  preferred_username: string;
  'custom:customerId': string;
  'custom:agreement_number': string;
  birthdate: string;
  'custom:terms_accepted': string;
  'custom:privacy_accepted': string;
  email_verified: string;
  given_name?: string;
  family_name?: string;
  'custom:rfc'?: string;
  phone_number?: string;
  phone_number_verified?: string;
  address?: string;
  'custom:customer_status'?: string;
}
