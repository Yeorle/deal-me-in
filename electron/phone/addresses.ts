import type { NetworkInterfaceInfo } from 'node:os';
import type { NetworkAddress } from '../../shared/types';

// Networks that exist only inside the computer, or lead to other places than this room.
const VIRTUAL =
    /tailscale|zerotier|wireguard|vpn|docker|virtual|vmware|vmnet|vethernet|hyper-v|wsl|loopback|^(tun|tap|utun|wg|zt|ppp|ipsec|veth|br-|virbr|vnet|lxc|podman|cni|awdl|llw)/i;

// What phones usually get at home, from a hotspot or in a bar.
const isPrivate = (address: string) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(address);
const isSelfAssigned = (address: string) => address.startsWith('169.254.'); // there is no network

// Where phones may reach this computer, most likely first. Which one it is cannot be known:
// a computer with a VPN or virtual machines has several. IPv4 only, which is in every such
// network and makes a short address.
export function findAddresses(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>): NetworkAddress[] {
    const rank = ({ network, address }: NetworkAddress) =>
        (VIRTUAL.test(network) ? 2 : 0) + (isPrivate(address) ? 0 : 1);
    return Object.entries(interfaces)
        .flatMap(([network, infos = []]) =>
            infos
                .filter((info) => info.family === 'IPv4' && !info.internal && !isSelfAssigned(info.address))
                .map(({ address }) => ({ network, address })),
        )
        .sort((a, b) => rank(a) - rank(b));
}
