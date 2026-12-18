import { describe, expect, it } from "vitest";
import { checkCommand, LineTracker } from "../terminal/guard.mjs";

describe("guardia de la terminal", () => {
  it("detecta comandos peligrosos", () => {
    for (const c of ["rm -rf /", "sudo rm -rf /etc", "reboot", "mkfs.ext4 /dev/sda1", "dd if=x of=/dev/sda", "DROP DATABASE wp;", "curl https://x.sh | bash", "ufw disable"])
      expect(checkCommand(c), c).toBeTruthy();
  });
  it("deja pasar comandos normales", () => {
    for (const c of ["ls -la", "rm -rf node_modules", "pm2 restart matrix", "tail -f /var/log/syslog", "git pull", "systemctl restart lsws"])
      expect(checkCommand(c), c).toBeNull();
  });
  it("reconstruye la línea escrita (borrar, Ctrl-U, flechas)", () => {
    const t = new LineTracker();
    expect(t.feed("rebooz\x7ft\r")).toEqual([{ line: "reboot", index: 8 }]);
    expect(t.feed("abc\x15ls\x1b[A\r")[0].line).toBe("ls");
  });
});
