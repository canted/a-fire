import { useMutation } from "../lib/swrQuery";
import { useApiClient } from "./useApiClient";
import { signInWithPasskey } from "../../src/lib/passkeys.web";
export function usePasskeySignIn() {
  const client = useApiClient();
  return useMutation<void, unknown, void>({
    mutationFn: () => signInWithPasskey(client),
  });
}
