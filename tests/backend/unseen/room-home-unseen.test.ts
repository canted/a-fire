import { ForbiddenException } from '@nestjs/common';
import { RoomHomeController } from '@server/api/v1/rooms/room-home.controller';
import { expect, it, vi } from 'vitest';

it('adds resolved unseen entry counts only after Room home authorization succeeds', async () => {
  const controller = new RoomHomeController();
  const fetchRoomHome = vi.fn().mockResolvedValue({ roomId: '4', members: [] });
  const countRoomEntries = vi.fn().mockResolvedValue(new Map([[30, 2]]));
  Object.assign(controller, { detail: { fetchRoomHome }, unseen: { countRoomEntries } });
  const request = { user: { id: 9 } } as never;
  await expect(controller.home(4, request)).resolves.toEqual({ roomId: '4', members: [], unseenEntries: { '30': 2 } });
  expect(countRoomEntries).toHaveBeenCalledWith(9, 4);
  countRoomEntries.mockClear();
  fetchRoomHome.mockRejectedValue(new ForbiddenException());
  await expect(controller.home(4, request)).rejects.toBeInstanceOf(ForbiddenException);
  expect(countRoomEntries).not.toHaveBeenCalled();
});
