import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { docTemplates } from './check'

/** Where the company's document templates live on every PC (like a shared Confluence space). */
export const TEMPLATE_DIR = `${HOME}/templates`

export const templatePath = (file: string) => `${TEMPLATE_DIR}/${file}`

/** Put the document templates in ~/templates (missing ones only: a player's edits stay). */
export async function installTemplates(disk: Disk) {
  await disk.mkdirp(TEMPLATE_DIR)
  for (const t of docTemplates)
    if (!(await disk.exists(templatePath(t.file)))) await disk.writeText(templatePath(t.file), t.text)
}
