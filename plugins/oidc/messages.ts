import { oidcPlugin } from "./plugin.ts";

const people = (count: number): string => (count === 1 ? "1 person" : `${String(count)} people`);

/** The plugin's texts, by key. */
export const messages = oidcPlugin.messages({
	en: {
		title: "OIDC sign-in",
		tickRead: "Read",
		way: (title: string) => title,

		signInTo: (server: string) => `Sign in to ${server}`,
		choose: "Choose where your account is. You come back to the page you opened.",
		comeBack: "You come back to the page you opened.",
		continueTo: (provider: string) => `Continue with ${provider}`,
		signInAgain: "Sign in again",
		ended: (hours: number) =>
			`A sign-in lasts ${lasting(hours)} on this server, and yours has ended. A message you were writing is still in this browser.`,
		anotherProvider: "Use another provider",
		anotherAccount: "Use another account",
		nobody: "Nobody can sign in now. Ask whoever runs this server to check its sign-in settings.",
		linkTitle: "Add your account",
		linkText: "From then on it signs you in as the owner you are here.",
		signingIn: "Signing in…",
		failedTitle: "Signing in didn't work",
		tryAgain: "Back to sign-in",
		refusedTitle: "You can't use this server yet",
		refused: (name: string, provider: string, server: string) =>
			`You signed in with ${provider} as ${name}, who isn't in a group that may use ${server}. Ask for one of these:`,
		removed: (name: string) => `${name} was removed from this server. Ask one of its owners.`,
		noGroups: (name: string, provider: string) =>
			`You signed in with ${provider} as ${name}, and it named no group that you are in. If you are in one of these, ask whoever runs this server to check its sign-in settings. Otherwise ask for one:`,
		unreachable: (provider: string) => `${provider} can't be reached now. Try again in a moment.`,
		notStarted: "This sign-in is too old, was used already or wasn't started in this browser.",
		signInFailed: "The provider's answer couldn't be accepted.",
		notOwner: "Only the person who set up the server can add an account.",
		alreadyUsed: (name: string) =>
			`${name} already uses this server as someone else. Make that person an owner instead.`,

		help: (file: string) =>
			`These come from ${file} in the server's policy folder. Only an administrator of the computer can change them.`,
		noFile: (file: string) =>
			`Nothing is set up, so Roam's own ways to sign in work as before. An administrator of the computer sets this up in ${file}, in the policy folder.`,
		held: (file: string) => `${file} can't be read now. What it said before stays in force.`,
		unreadable: (file: string) =>
			`${file} can't be read, so nobody can sign in. Only a link made on the server itself works.`,
		providers: "Providers",
		everyone: "Everyone",
		lasts: "A sign-in lasts",
		hours: lasting,
		links: "Invite links and device links",
		off: "Off",
		thisDevice: "This device",
		whoUses: "Who may use it",
		onlyOwners: "Owners and Admins at Global",
		onlyOwnersHint: "Agents too: only in sessions where nobody else can write",
		roamDecides: "As set in Share",
		you: "You",
		yourAccount: "Your account at a provider",
		yourAccountHint: "Until then you sign in with a link made on the server",
		linked: (providers: string) => `Added: ${providers}`,
		link: "Add an account",
		people,
		summary: (host: string, groups: number) => `${host}, ${groups === 1 ? "1 group" : `${String(groups)} groups`}`,
		nobodySignsIn: "Nobody can sign in",
		answers: "Answering",
		silent: "Not answering",
		notAsked: "Not asked yet",
		asked: (time: string) => `Checked at ${time}`,
		provider: "Provider",
		groups: "Groups that may sign in",
		groupHint: (claim: string, count: number) => `${claim}, ${people(count)}`,
		groupEmpty: (claim: string) => `${claim}, nobody has signed in yet`,
		roleAt: (role: string) => `${role} at Global`,
		inShare: "Set in Share",
		rolesHelp:
			"Someone in several groups gets the highest role. A role shown here comes back at the next sign-in if someone changes it in Share.",
		problems: "What is wrong",
		stillWorking: "People who are signed in stay until their time ends. The other providers keep working.",
		badKey: "Its key in the file can't be used",
		badKeyHint: "Use up to 31 lowercase letters, digits and dashes.",
		tooMany: (most: number) => `Only the first ${String(most)} providers work`,
		tooManyHint: "Take one out of the file to use this one.",
		noSecret: "The client secret is missing",
		noSecretHint: (variable: string) => `The file names ${variable}, and the server has no such variable.`,
		sameName: "Two groups have the same name",
		sameNameHint: (name: string) =>
			`Another group in the file is called ${name} too. Share couldn't tell them apart.`,
		noGroupsTitle: "The last sign-in came without groups",
		noGroupsHint:
			"That person may be in no group. If they are in one, have the provider send groups to this app, or name another claim or scope in the file.",
		deviceLost:
			"Agents here can't use This device, because someone other than owners and Admins at Global could write here. To work on it, start a session that only they can write in.",
		deviceAtRisk:
			"Agents lose This device for good in every session where someone other than owners and Admins at Global gets a role above Viewer.",

		viewer: "Viewer",
		participant: "Participant",
		editor: "Editor",
		admin: "Admin",

		noInvites: "People join by signing in",
		noInvitesText:
			"Invite links don't open on this server. Ask for the person to be added to one of the groups that may sign in, then give that group a role here.",
		noDeviceLinks: "On the other device, open this address and sign in there.",
	},
});

function lasting(hours: number): string {
	if (hours < 1) {
		return `${String(Math.max(1, Math.round(hours * 60)))} min`;
	}

	return hours === 1 ? "1 hour" : `${String(hours)} hours`;
}
