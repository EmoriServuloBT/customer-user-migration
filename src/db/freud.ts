import sql from 'mssql';
import type { CustomerProfileData } from '../types';

let pool: sql.ConnectionPool | null = null;

async function getPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;

  const cp = new sql.ConnectionPool({
    server: process.env.FREUD_DB_SERVER!,
    port: parseInt(process.env.FREUD_DB_PORT || '1433', 10),
    database: process.env.FREUD_DB_DATABASE!,
    user: process.env.FREUD_DB_USER!,
    password: process.env.FREUD_DB_PASSWORD!,
    options: {
      encrypt: true,
      trustServerCertificate: process.env.NODE_ENV !== 'production',
    },
    pool: { max: 5, min: 0, idleTimeoutMillis: 30_000 },
    connectionTimeout: 10_000,
    requestTimeout: 10_000,
  });
  pool = await cp.connect();

  return pool;
}

export async function findCustomerProfile(
  identifier: string,
  dateOfBirth: string,
): Promise<CustomerProfileData | null> {
  if (process.env.NODE_ENV !== 'production' && !process.env.USE_REAL_DB) {
    return null;
  }

  const db = await getPool();
  const result = await db
    .request()
    .input('identifier',   sql.NVarChar(50), identifier)
    .input('dateOfBirth',  sql.NVarChar(10), dateOfBirth.slice(0, 10))
    .query<CustomerProfileData>(`
      SELECT TOP 1
        C.Customer_Id                        AS customerId,
        ISNULL(LTRIM(RTRIM(C.Forename)), '') AS firstName,
        ISNULL(LTRIM(RTRIM(C.Surname)), '')  AS lastName,
        C.PIN                                AS rfc,
        C.Mobile_Tel_Num                     AS cellphone,
        C.Email_Address                      AS email,
        C.Customer_Status_Code               AS customerStatus,
        REPLACE(REPLACE(CA.Full_Address, CHAR(13), ' '), CHAR(10), ' ') AS address
      FROM NFS_DBO.Customer_Table C WITH(NOLOCK)
      LEFT JOIN NFS_DBO.Agreement_Table A WITH(NOLOCK)
        ON A.Customer_Id = C.Customer_Id
      LEFT JOIN NFS_DBO.Customer_Address_Table CA WITH(NOLOCK)
        ON CA.Customer_Id = C.Customer_Id AND CA.Customer_Address_Type_Code = 'CU'
      WHERE (C.Customer_Id = @identifier OR A.Agreement_Num = @identifier)
        AND C.Birth_Date >= @dateOfBirth
        AND C.Birth_Date < DATEADD(day, 1, @dateOfBirth)
    `);

  return result.recordset[0] ?? null;
}
