import { ForbiddenException } from '@nestjs/common';
import { RoomHomeController } from '@server/api/v1/rooms/room-home.controller';
import { expect, it, vi } from 'vitest';

it('adds resolved unseen entry counts only after Room home authorization succeeds', async () => {
  const controller = new RoomHomeController();
  const fetchRoomHome = vi.fn().mockResolvedValue({ roomId: '4', members: [] });
  const countRoomActivity = vi.fn().mockResolvedValue({ entries: new Map([[30, 2]]), posts: new Map([[30, 1]]) });
  Object.assign(controller, { detail: { fetchRoomHome }, unseen: { countRoomActivity, roomEntryAuthors: vi.fn().mockResolvedValue({ "30": "7" }) } });
  const request = { user: { id: 9 } } as never;
  await expect(controller.home(4, request)).resolves.toEqual({ roomId: '4', members: [], unseenEntries: { '30': 2 }, unseenEntryAuthors: { '30': '7' }, unseenPostEntries: { '30': 1 } });
  expect(countRoomActivity).toHaveBeenCalledWith(9, 4);
  countRoomActivity.mockClear();
  fetchRoomHome.mockRejectedValue(new ForbiddenException());
  await expect(controller.home(4, request)).rejects.toBeInstanceOf(ForbiddenException);
  expect(countRoomActivity).not.toHaveBeenCalled();
});

it('never labels own entries unseen and keeps replies separate from name badges', async () => {
  const controller = new RoomHomeController();
  Object.assign(controller, { detail: { fetchRoomHome: vi.fn().mockResolvedValue({ members: [] }) }, unseen: {
    countRoomActivity: vi.fn().mockResolvedValue({ entries: new Map([[30, 4], [31, 2], [32, 1]]), posts: new Map([[30, 1], [32, 1]]) }),
    roomEntryAuthors: vi.fn().mockResolvedValue({ "30": "9", "31": "7", "32": "9" }),
  } });
  const result = await controller.home(4, { user: { id: 9 } } as never);
  expect(result.unseenPostEntries).toEqual({});
  expect(result.unseenEntries).toEqual({ "30": 3, "31": 2 });
});
