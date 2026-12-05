/**
 * A git remote as the address of its web page:
 *
 *   git@github.com:user/repo.git      →  https://github.com/user/repo
 *   https://github.com/user/repo.git  →  https://github.com/user/repo
 *
 * The result is built into the app, so it is put together from the host and the path alone.
 * A user name or an access token kept in the remote never comes along, and a remote that is
 * not a web address at all (a folder, another machine on the network) gives nothing.
 */
export function webAddress(remote: string): string {
  const overSsh = /^[\w.-]+@([\w.-]+):(?!\/\/)(.+)$/.exec(remote.trim());
  try {
    const { protocol, hostname, pathname } = new URL(
      overSsh ? `https://${overSsh[1]}/${overSsh[2]}` : remote.trim(),
    );
    if (!["https:", "http:", "ssh:", "git:"].includes(protocol) || !hostname) return "";
    return `https://${hostname}${pathname.replace(/\.git$/, "").replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}
