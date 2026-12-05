import { saveDriveStatus } from "@/lib/data.functions";
import { getDriveAccountEmail, setupDrive } from "@/lib/drive";

const DONE_KEY = "ts.drive.registered";

/**
 * Prepares the user's own Google Drive (creates the "Transfer Set Records" folder) and tells the server
 * that Drive is connected. Runs once per browser session after a Drive token is available, so every
 * signed-in user ends up with Drive set up without extra steps. Never throws: Drive is optional.
 */
export async function registerDrive(force = false): Promise<boolean> {
  try {
    if (!force && sessionStorage.getItem(DONE_KEY) === "1") return true;
  } catch {
    /* storage blocked: just run the setup */
  }
  try {
    await setupDrive();
    const email = await getDriveAccountEmail().catch(() => null);
    await saveDriveStatus({ data: { connected: true, email } }).catch(() => undefined);
    try {
      sessionStorage.setItem(DONE_KEY, "1");
    } catch {
      /* ignore */
    }
    return true;
  } catch {
    return false;
  }
}

export function forgetDriveRegistration() {
  try {
    sessionStorage.removeItem(DONE_KEY);
  } catch {
    /* ignore */
  }
}
