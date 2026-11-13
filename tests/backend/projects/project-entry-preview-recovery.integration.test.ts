import 'reflect-metadata'
import { expect, it, vi } from 'vitest'
import { PrismaService } from '../../../server/prisma/prisma.service'
import { ProjectEntriesService } from '../../../server/api/v1/projects/project-entries.service'

it('repairs failed preview metadata on authorized reads and retains it without changing the entry revision', async () => {
  const prisma = new PrismaService(), now = new Date()
  const user = await prisma.user.create({ data: { username: 'Preview owner', email: `${crypto.randomUUID()}@preview.test`, created_at: now, updated_at: now } })
  const project = await prisma.project.create({ data: { owner_id: user.id, name: 'Preview recovery', created_at: now, updated_at: now } })
  const url = 'https://example.org/art'
  const entry = await prisma.entry.create({ data: { project_id: project.id, user_id: user.id, status: 'published', creation_origin: 'project_material', created_at: now, updated_at: now, format_data: { entry_link_previews: [{ url, hidden: false, preview: { id: 1, url, status: 'failed' } }] } } })
  await prisma.document.create({ data: { docable_type: 'Post', docable_id: entry.id, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: url }] }] }, created_at: now, updated_at: now } })
  const resolve = vi.fn(async () => ({ id: 1, url, status: 'ready', image_url: 'https://example.org/art.jpg' }))
  const service = new ProjectEntriesService()
  Object.assign(service, { prisma, linkPreviews: { resolve } })
  try {
    await expect(service.show(project.id, entry.id, user.id + 999999)).rejects.toThrow()
    expect(resolve).not.toHaveBeenCalled()
    expect((await service.show(project.id, entry.id, user.id)).format_data).toMatchObject({ entry_link_previews: [{ preview: { status: 'ready', image_url: 'https://example.org/art.jpg' } }] })
    expect((await prisma.entry.findUniqueOrThrow({ where: { id: entry.id } })).updated_at).toEqual(entry.updated_at)
    await service.show(project.id, entry.id, user.id)
    expect(resolve).toHaveBeenCalledOnce()
  } finally {
    await prisma.document.deleteMany({ where: { docable_type: 'Post', docable_id: entry.id } })
    await prisma.entry.delete({ where: { id: entry.id } })
    await prisma.project.delete({ where: { id: project.id } })
    await prisma.user.delete({ where: { id: user.id } })
    await prisma.$disconnect()
  }
})
