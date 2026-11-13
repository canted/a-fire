import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { client } from '../lib/api';

type Request = { client_name: string; callback_origin: string; scope: string };
type Decision = { approve: boolean; project_id?: number; room_id?: number; reporting_consent?: boolean };
export function useAgentAuthorization(id?: string) {
  const key = id ? `/v1/agent-authorization/${encodeURIComponent(id)}` : null;
  const query = useSWR(key, path => client.get<Request>(path));
  const decide = useSWRMutation(key, (path, { arg }: { arg: Decision }) => client.post<{ redirect: string }>(path, arg), { populateCache: false });
  return { query, decide };
}
