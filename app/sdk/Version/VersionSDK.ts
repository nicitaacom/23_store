import type { TDeleteColumnsConfig } from "./types/TDeleteColumnsConfig"
import type { TDeleteTablesConfig } from "./types/TDeleteTablesConfig"
import type { TAddColumnsConfig } from "./types/TAddColumnsConfig"
import type { TReleaseEmailBody } from "./types/TReleaseEmailBody"
import type { TMigrationConfig } from "./types/TMigrationConfig"
import type { TSQLUpdateConfig } from "./types/TSQLUpdateConfig"
import type { TUpdRedisConfig } from "./types/TUpdRedisConfig"
import { executeSQLAction } from "./actions/executeSQLAction"
import { addColumnsToTablesAction } from "./actions/addColumnsToTablesAction"
import { appendDBRowsAction } from "./actions/appendDBRowsAction"
import { deleteColumnsFromTablesAction } from "./actions/deleteColumnsFromTablesAction"
import { deleteTablesAction } from "./actions/deleteTablesAction"
import { selectDBAllTableNamesAction } from "./actions/selectDBAllTableNamesAction"
import { sendEmailToUserAction } from "./actions/sendEmailToAllUsersAction"
import { updRedisAction } from "./actions/updRedisAction"
import { updateTableAction } from "./actions/updateTableAction"
import { updateTablesMigrationAction } from "./actions/updateTablesMigrationAction"
import type { TEmailSenderUsername } from "@/libs/resendSender"

export class VersionSDK {
  public migrateColumns(tableNames: string[], config: TMigrationConfig): Promise<void | string> {
    return updateTablesMigrationAction(tableNames, config)
  }

  public deleteTables(config: TDeleteTablesConfig): Promise<void | string> {
    return deleteTablesAction(config)
  }

  public selectAllTableNames(): Promise<string[] | string> {
    return selectDBAllTableNamesAction()
  }

  public addColumnToTables(tableNames: string[], config: TAddColumnsConfig): Promise<void | string> {
    return addColumnsToTablesAction(tableNames, config)
  }

  public deleteColumnsFromTables(tableNames: string[], config: TDeleteColumnsConfig): Promise<void | string> {
    return deleteColumnsFromTablesAction(tableNames, config)
  }

  public updateTables(config: TSQLUpdateConfig): Promise<void | string> {
    return updateTableAction(config)
  }

  public updRedis(config: TUpdRedisConfig): Promise<void | string> {
    return updRedisAction(config)
  }

  public executeSQL(sql: string): Promise<void | string> {
    return executeSQLAction(sql)
  }

  public reloadAPISchema(): Promise<void | string> {
    return this.executeSQL("NOTIFY pgrst, 'reload schema';")
  }

  public appendDBRows(tableName: string, rows: Record<string, unknown>[]): Promise<void | string> {
    return appendDBRowsAction(tableName, rows)
  }

  public sendEmailToUser(
    email: string,
    content: TReleaseEmailBody,
    subject: string,
    fromEmailUsername: TEmailSenderUsername,
    idempotencyKey?: string,
  ): Promise<void | string> {
    return sendEmailToUserAction(email, content, subject, fromEmailUsername, idempotencyKey)
  }
}

export const versionSDK = new VersionSDK()
