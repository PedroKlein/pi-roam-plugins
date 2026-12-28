# Changelog

## [0.1.0]

- People sign in at one or more OIDC providers, and only people in the groups of the settings file get in. Invite links,
  device links and other ways to sign in are off meanwhile, except the owner's link on the server itself.
- Groups of the provider are groups in Roam. The file can give each a role at Global.
- Sign-ins last at most 24 hours. The page then offers the provider used last.
- `onlyOwnersUseThisDevice` keeps members, and the agents of sessions they can write in, off This device.
- Settings show each provider, its groups, and what keeps it from working.
