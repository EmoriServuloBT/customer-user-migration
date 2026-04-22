import sql from 'mssql';
import type { CustomerProfileData } from '../types';

let pool: sql.ConnectionPool | null = null;

async function getPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;

  pool = await sql.connect({
    server: process.env.ORIG_DB_SERVER!,
    port: parseInt(process.env.ORIG_DB_PORT || '1433', 10),
    database: process.env.ORIG_DB_DATABASE!,
    user: process.env.ORIG_DB_USER!,
    password: process.env.ORIG_DB_PASSWORD!,
    options: {
      encrypt: true,
      trustServerCertificate: process.env.NODE_ENV !== 'production',
    },
    pool: { max: 5, min: 0, idleTimeoutMillis: 30_000 },
    connectionTimeout: 10_000,
    requestTimeout: 10_000,
  });

  return pool;
}

export async function findCustomerProfile(
  agreementNumber: string,
): Promise<CustomerProfileData | null> {
  if (process.env.NODE_ENV !== 'production' && !process.env.USE_REAL_DB) {
    return null;
  }

  const db = await getPool();
  const result = await db
    .request()
    .input('agreementNumber', sql.NVarChar(50), agreementNumber)
    .query<CustomerProfileData>(`
      SELECT TOP 1
        CAST(EC.Cliente AS NVARCHAR(64))                              AS customerId,
        DKYC.NombreKYC                                                AS firstname,
        DKYC.ApellidoPaternoKYC + ' ' + DKYC.ApellidoMaternoKYC      AS lastname,
        EC.RFCCliente                                                 AS rfc,
        ECIS.Celular                                                  AS cellphone,
        ECIS.Correo                                                   AS email,
        NULL                                                          AS customerStatus,
        EC.DomicilioCliente                                           AS address
      FROM ExpedienteCliente EC WITH(NOLOCK)
      INNER JOIN DetalleKYC DKYC WITH(NOLOCK)
        ON DKYC.IdExpedienteCliente = EC.IdExpedienteCliente
      INNER JOIN ExpedienteCIS ECIS WITH(NOLOCK)
        ON EC.IdExpedienteCliente = ECIS.IdExpedienteCliente
      WHERE EC.numeroContrato = @agreementNumber
      ORDER BY
        CASE WHEN EC.Cliente > 0 THEN 0 ELSE 1 END,
        CASE WHEN EC.IdPaso IN (19,22,24,30,36,38) THEN 0 ELSE 1 END
    `);

  return result.recordset[0] ?? null;
}
