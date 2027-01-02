# Changelog

## Unreleased

### Bug Fixes

- **client:** **Breaking:** Remove `$match()`, `createRpcHelper`, and the `rpc4next/client/helper` entry point. URL parsing and matching should be handled by the application. Regenerate clients: static `$match` route keys are now emitted as `$match` instead of `%24match`.
- **client:** Convert numeric dynamic route inputs to strings in `$url().params` to match the generated result types ([#799](https://github.com/watanabe-1/rpc4next/issues/799)). Numeric inputs remain supported; code relying on numeric result params now receives strings.

## [0.19.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.18.0...rpc4next-v0.19.0) (2027-01-02)


### Features

* **openapi:** Expand contract coverage and isolate export diagnostics ([#934](https://github.com/watanabe-1/rpc4next/issues/934)) ([634143a](https://github.com/watanabe-1/rpc4next/commit/634143a195610681052cab6b1dd06254834ef193))
* **openapi:** Export OpenAPI 3.1 from selected procedure contracts ([#928](https://github.com/watanabe-1/rpc4next/issues/928)) ([3c999b7](https://github.com/watanabe-1/rpc4next/commit/3c999b76e4d5d46314b1b5fc2b304fbb63bcd7d8)), refs [#926](https://github.com/watanabe-1/rpc4next/issues/926)


### Bug Fixes

* **monorepo:** Correct CLI previews and reject lossy OpenAPI inputs ([4926228](https://github.com/watanabe-1/rpc4next/commit/4926228676d02c897e3aeee79751d3ab78cda4cf))
* **monorepo:** Guard generated outputs and align RPC response contracts ([#940](https://github.com/watanabe-1/rpc4next/issues/940)) ([f8f2324](https://github.com/watanabe-1/rpc4next/commit/f8f232460e6f8361e718adc4efb1f831f359b893))
* **monorepo:** Preserve consumer types and validate CLI configuration ([#929](https://github.com/watanabe-1/rpc4next/issues/929)) ([56c1e01](https://github.com/watanabe-1/rpc4next/commit/56c1e0183b074a921dbc27c21c45b2cc6ed04b7a))
* **monorepo:** Refresh body media types and check generated fixtures ([#932](https://github.com/watanabe-1/rpc4next/issues/932)) ([47938b1](https://github.com/watanabe-1/rpc4next/commit/47938b1f5a70e96a49633311b0aa836446e281d1))

## [0.18.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.17.0...rpc4next-v0.18.0) (2026-12-05)

### Features

- **client:** Support file-specific page tests ([#781](https://github.com/watanabe-1/rpc4next/issues/781)) ([c8c1c3c](https://github.com/watanabe-1/rpc4next/commit/c8c1c3cedd40c6266c6dd7691cc93dd8373a80fb))

### Bug Fixes

- **client:** Default to managed cookies ([#791](https://github.com/watanabe-1/rpc4next/issues/791)) ([f9c1af1](https://github.com/watanabe-1/rpc4next/commit/f9c1af13ebfab1c23c34eecb7d86e351dd729c82))
- **client:** Expose fetch response APIs without server cookies ([#839](https://github.com/watanabe-1/rpc4next/issues/839)) ([0d4d006](https://github.com/watanabe-1/rpc4next/commit/0d4d006a6c709f93bc443745cfe150ea26a43d51))
- **client:** Normalize numeric URL result params ([#805](https://github.com/watanabe-1/rpc4next/issues/805)) ([8f1db86](https://github.com/watanabe-1/rpc4next/commit/8f1db86dbed767d5c52d75a0479bd0ef6ff896aa))
- **client:** Normalize parameterized response media types ([#853](https://github.com/watanabe-1/rpc4next/issues/853)) ([59442de](https://github.com/watanabe-1/rpc4next/commit/59442def8f9baf559a21191802b37584561b6515))
- **client:** Omit undefined typed headers and cookies ([#827](https://github.com/watanabe-1/rpc4next/issues/827)) ([dfa6631](https://github.com/watanabe-1/rpc4next/commit/dfa6631027ff759ea599b8293ccbecc4618a928d))
- **client:** Preserve catalog statuses in response types ([#818](https://github.com/watanabe-1/rpc4next/issues/818)) ([7a825da](https://github.com/watanabe-1/rpc4next/commit/7a825daf9c7203dbcd3c5e459a6617ae461ef86e))
- **client:** Preserve error codes across mixed error formats ([#831](https://github.com/watanabe-1/rpc4next/issues/831)) ([e8adacc](https://github.com/watanabe-1/rpc4next/commit/e8adaccf217ec328ce35ea8b302f2875d750be34))
- **client:** Preserve slashes in static match keys ([#829](https://github.com/watanabe-1/rpc4next/issues/829)) ([c4b73a6](https://github.com/watanabe-1/rpc4next/commit/c4b73a68dc9beea9c68a5577f04a9d3dc005ab21))
- **client:** Validate URL matches with required schemas ([#807](https://github.com/watanabe-1/rpc4next/issues/807)) ([a63aed3](https://github.com/watanabe-1/rpc4next/commit/a63aed32ef622fe142ee279c86c937fb239cc3e8))
- **server:** Check params compatibility in either binding order ([#852](https://github.com/watanabe-1/rpc4next/issues/852)) ([7d599d2](https://github.com/watanabe-1/rpc4next/commit/7d599d2eec3a12583194d685cd3f2ed545df0a3e))
- **server:** Correct absolute redirect URL guidance ([#830](https://github.com/watanabe-1/rpc4next/issues/830)) ([359c83c](https://github.com/watanabe-1/rpc4next/commit/359c83ccefeff3ebfa39c52090f550533037c215))
- **server:** Enforce response status type constraints ([#816](https://github.com/watanabe-1/rpc4next/issues/816)) ([de727fe](https://github.com/watanabe-1/rpc4next/commit/de727fe481c0bf3003db16ac031257be035dc309))
- **server:** Handle body parse failures in validation hooks ([#779](https://github.com/watanabe-1/rpc4next/issues/779)) ([3dc6e4c](https://github.com/watanabe-1/rpc4next/commit/3dc6e4ce783103ebbefda8833eb9db7333dd00d4))
- **server:** Honor empty validation hook responses ([#862](https://github.com/watanabe-1/rpc4next/issues/862)) ([fc736b3](https://github.com/watanabe-1/rpc4next/commit/fc736b3785c34068055dccacdf3736536facb791))
- **server:** Keep raw body JSON payloads unknown ([#832](https://github.com/watanabe-1/rpc4next/issues/832)) ([5fb0329](https://github.com/watanabe-1/rpc4next/commit/5fb03291c06949249941afa5aa5a65f220f850e9))
- **server:** Match middleware context types to shallow merges ([#850](https://github.com/watanabe-1/rpc4next/issues/850)) ([6825113](https://github.com/watanabe-1/rpc4next/commit/68251130725353551f145c7b3c08c16f588da885))
- **server:** Preserve default statuses in response helper types ([#828](https://github.com/watanabe-1/rpc4next/issues/828)) ([ea5e8df](https://github.com/watanabe-1/rpc4next/commit/ea5e8df884cbcbd9fa9f5a95f82d15a1e0850b93))
- **server:** Preserve response types when validation hooks are omitted ([#860](https://github.com/watanabe-1/rpc4next/issues/860)) ([e090f3f](https://github.com/watanabe-1/rpc4next/commit/e090f3f01ee6c492c34dea704ceded81d0ea7ecb))
- **server:** Reflect middleware exits in page render types ([#837](https://github.com/watanabe-1/rpc4next/issues/837)) ([8a03cc5](https://github.com/watanabe-1/rpc4next/commit/8a03cc5fa5cf0a720c3cf645c5308ef104f6c1e8))

## [0.17.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.16.1...rpc4next-v0.17.0) (2026-11-25)

### Features

- **client:** Support managed cookie transport ([#768](https://github.com/watanabe-1/rpc4next/issues/768)) ([187986d](https://github.com/watanabe-1/rpc4next/commit/187986d3ebe9a1b7c73433f24df0296d241f8349))
- **rpc4next:** Execute inputs and middleware in declaration order ([#775](https://github.com/watanabe-1/rpc4next/issues/775)) ([1b36310](https://github.com/watanabe-1/rpc4next/commit/1b36310ca8a5ef8f26f4521425e5a7a50389c819))

### Bug Fixes

- **client:** Infer serialized JSON response types ([#769](https://github.com/watanabe-1/rpc4next/issues/769)) ([58b8bac](https://github.com/watanabe-1/rpc4next/commit/58b8bac4b12a13e6d0576447cd1c38f9bfc3b34f))
- **client:** Infer synchronous route handler responses ([#719](https://github.com/watanabe-1/rpc4next/issues/719)) ([eafd519](https://github.com/watanabe-1/rpc4next/commit/eafd519af5b66b53aac2917a41da1ee337a2f7b5))
- **client:** Preserve abort errors ([#737](https://github.com/watanabe-1/rpc4next/issues/737)) ([f1478ad](https://github.com/watanabe-1/rpc4next/commit/f1478ade6502c19ef0d83cae9ef7ec2f5e7b2bbb))
- **client:** Preserve prototype-sensitive match params ([#720](https://github.com/watanabe-1/rpc4next/issues/720)) ([9aacdf3](https://github.com/watanabe-1/rpc4next/commit/9aacdf311512cab45d61c0ba90a4b88c9fed61db))
- **client:** Propagate successful response body errors ([#736](https://github.com/watanabe-1/rpc4next/issues/736)) ([eaadb00](https://github.com/watanabe-1/rpc4next/commit/eaadb004c16ce4663b14c630b6640369fd009d59))
- **client:** Reject dot segments in dynamic parameters ([#731](https://github.com/watanabe-1/rpc4next/issues/731)) ([dbc8584](https://github.com/watanabe-1/rpc4next/commit/dbc85849bd680df8c509decadeef1b4806912787))
- **client:** Reject empty dynamic path segments ([#767](https://github.com/watanabe-1/rpc4next/issues/767)) ([cfdc59b](https://github.com/watanabe-1/rpc4next/commit/cfdc59b5e7f0c8e3bfbfaa3b74f1a5879f148090))
- **cli:** Escape static then route keys ([#730](https://github.com/watanabe-1/rpc4next/issues/730)) ([48ac0f7](https://github.com/watanabe-1/rpc4next/commit/48ac0f7744c0f998d96e3a5ccd33ac12cad25c3e))
- **server:** Apply per-input page validation error hooks ([#722](https://github.com/watanabe-1/rpc4next/issues/722)) ([f5cdcf0](https://github.com/watanabe-1/rpc4next/commit/f5cdcf0b12a7aa4276e93e1118b8aeba2c514e58))
- **server:** Preserve empty procedure handler results ([#723](https://github.com/watanabe-1/rpc4next/issues/723)) ([a940c12](https://github.com/watanabe-1/rpc4next/commit/a940c127cdeb8f65c358bd3f97b4e4d12848f39a))
- **server:** Preserve original page request parameters ([#744](https://github.com/watanabe-1/rpc4next/issues/744)) ([b478afb](https://github.com/watanabe-1/rpc4next/commit/b478afb1d3e0e2a5ea63114f2009c518b847fe8e))
- **server:** Rethrow Next.js control-flow exceptions ([#721](https://github.com/watanabe-1/rpc4next/issues/721)) ([ac73605](https://github.com/watanabe-1/rpc4next/commit/ac73605a3449fb759c3c95d0547313e920eb5be2))

## [0.16.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.16.0...rpc4next-v0.16.1) (2026-11-15)

### Bug Fixes

- **client:** Encode static route segments without double encoding ([#707](https://github.com/watanabe-1/rpc4next/issues/707)) ([057d1fa](https://github.com/watanabe-1/rpc4next/commit/057d1fa8a369d421874c2a0f115faad0ca50d393))
- **client:** Normalize static segments in test route matching ([#709](https://github.com/watanabe-1/rpc4next/issues/709)) ([b3c13bf](https://github.com/watanabe-1/rpc4next/commit/b3c13bfc97d6ece36dad98da52c4dfc008c6f31f))
- **client:** Preserve AbortSignal instances during deep merge ([#702](https://github.com/watanabe-1/rpc4next/issues/702)) ([e0334bf](https://github.com/watanabe-1/rpc4next/commit/e0334bf88569a5d9fd892eb0d70702709fa5bf3e))
- **client:** Preserve catch-all arrays in test clients ([#708](https://github.com/watanabe-1/rpc4next/issues/708)) ([3c68b50](https://github.com/watanabe-1/rpc4next/commit/3c68b5021a3e4d3c8203218da5c7d4d9a457de1e))
- **client:** Preserve empty successful text responses ([#710](https://github.com/watanabe-1/rpc4next/issues/710)) ([90852a1](https://github.com/watanabe-1/rpc4next/commit/90852a1a1a349f740cd561c25b4fcd01cb09675f))
- **client:** Preserve parameter names and encoded path boundaries ([#704](https://github.com/watanabe-1/rpc4next/issues/704)) ([3016687](https://github.com/watanabe-1/rpc4next/commit/301668738d06bc2a0b3af9f271bd8704bd0ff3b1))
- **client:** Preserve underscored dynamic parameter names ([#712](https://github.com/watanabe-1/rpc4next/issues/712)) ([ca8e60f](https://github.com/watanabe-1/rpc4next/commit/ca8e60f16d875bbff942a0aa2d1628ba6599d86c))
- **server:** Handle async page render errors with onError ([#703](https://github.com/watanabe-1/rpc4next/issues/703)) ([5efd1a8](https://github.com/watanabe-1/rpc4next/commit/5efd1a889b469a3a4cc68f49db5afd3966c30142))
- **server:** Preserve multiple Set-Cookie response headers ([#711](https://github.com/watanabe-1/rpc4next/issues/711)) ([1def83f](https://github.com/watanabe-1/rpc4next/commit/1def83faed79fb0fa7b8547979d9528a7b328312))
- **server:** Preserve static page route segments ([#713](https://github.com/watanabe-1/rpc4next/issues/713)) ([647f7a7](https://github.com/watanabe-1/rpc4next/commit/647f7a7acbd5bb06902a192408eaa3f582b6d2ed))

## [0.16.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.15.0...rpc4next-v0.16.0) (2026-10-13)

### ⚠ BREAKING CHANGES

- **rpc4next-cli:** generate route contracts with separated public types ([#653](https://github.com/watanabe-1/rpc4next/issues/653))
- **rpc4next:** Generated types have moved to dedicated subpaths.

### Code Refactoring

- **rpc4next-cli:** generate route contracts with separated public types ([#653](https://github.com/watanabe-1/rpc4next/issues/653)) ([cfeabdf](https://github.com/watanabe-1/rpc4next/commit/cfeabdf850eab51bfe1c0c063be40ceb128ef900))
- **rpc4next:** separate generated types from public APIs ([#653](https://github.com/watanabe-1/rpc4next/issues/653)) ([cfeabdf](https://github.com/watanabe-1/rpc4next/commit/cfeabdf850eab51bfe1c0c063be40ceb128ef900))

## [0.15.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.14.0...rpc4next-v0.15.0) (2026-10-12)

### Features

- Add page procedure testing support ([#643](https://github.com/watanabe-1/rpc4next/issues/643)) ([c55a569](https://github.com/watanabe-1/rpc4next/commit/c55a5690d6feea3c874b523cf1a58119af319c7f))
- **rpc:** Infer page render result types in test clients ([#645](https://github.com/watanabe-1/rpc4next/issues/645)) ([5150134](https://github.com/watanabe-1/rpc4next/commit/515013400638c1fa8267a3d5102dc29aa682b764))

## [0.14.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.13.0...rpc4next-v0.14.0) (2026-10-11)

### Features

- Add typed RPC test client with generated route manifests ([#635](https://github.com/watanabe-1/rpc4next/issues/635)) ([3d7af80](https://github.com/watanabe-1/rpc4next/commit/3d7af80edf9b9cc072fad35a954ed2512ecfcc56))
- **client:** Add reusable RPC type inference utilities ([#634](https://github.com/watanabe-1/rpc4next/issues/634)) ([b704a95](https://github.com/watanabe-1/rpc4next/commit/b704a95e653bd2b180db4028a2e5d8d913e66b99))
- **rpc4next:** Introduce route and page procedure factories ([#630](https://github.com/watanabe-1/rpc4next/issues/630)) ([e752cec](https://github.com/watanabe-1/rpc4next/commit/e752cec41a8a420520c79fee985138ffb9c07918))

### Bug Fixes

- **cli:** Prevent test route manifests from leaking into client bundles ([#636](https://github.com/watanabe-1/rpc4next/issues/636)) ([b6d1dac](https://github.com/watanabe-1/rpc4next/commit/b6d1dac5dd3a7d58e5292cd54e4f39031639ed54))
- **rpc4next:** Hide incompatible procedure terminal methods ([#633](https://github.com/watanabe-1/rpc4next/issues/633)) ([3197d40](https://github.com/watanabe-1/rpc4next/commit/3197d40585c6aa94004f800ebf7584bdb1e54eb1))

## [0.13.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.12.0...rpc4next-v0.13.0) (2026-10-09)

### ⚠ BREAKING CHANGES

- **rpc4next:** The public nextRoute export and the .nextRoute() and .nextPage() terminal APIs have been removed. Consumers must migrate to the new method-specific terminals and .page().

### Features

- **client:** add file response unwrapping ([#570](https://github.com/watanabe-1/rpc4next/issues/570)) ([be59572](https://github.com/watanabe-1/rpc4next/commit/be59572852279d2c3285c249a552f0a8a0e2008a))
- **client:** detect generated schema version mismatches ([#572](https://github.com/watanabe-1/rpc4next/issues/572)) ([6f78003](https://github.com/watanabe-1/rpc4next/commit/6f78003935be09af8b83a918e75c6bc2d2d3c0a8))
- **errors:** add project error catalogs ([#579](https://github.com/watanabe-1/rpc4next/issues/579)) ([0cbb3d7](https://github.com/watanabe-1/rpc4next/commit/0cbb3d7c8afca98ceb83595569133fb78805879c))
- Infer page query types from searchParams props ([#627](https://github.com/watanabe-1/rpc4next/issues/627)) ([1923b30](https://github.com/watanabe-1/rpc4next/commit/1923b3075833e4ae5610f461afde395ae0cb774e))

### Bug Fixes

- **client:** handle no-body response statuses ([#567](https://github.com/watanabe-1/rpc4next/issues/567)) ([bc7ff25](https://github.com/watanabe-1/rpc4next/commit/bc7ff25a4f2757f8a27c725b84e4341e784fe619))
- **client:** parse XML and YAML responses as text ([#569](https://github.com/watanabe-1/rpc4next/issues/569)) ([16a0701](https://github.com/watanabe-1/rpc4next/commit/16a07010c79def99eda1faf2b9dfd286dcb27a6a))
- **procedure:** enforce exclusive route and page defaults ([#576](https://github.com/watanabe-1/rpc4next/issues/576)) ([d0e5de6](https://github.com/watanabe-1/rpc4next/commit/d0e5de68ab1c59e82c1e1ed0874f73aa15c4a9cd))

### Code Refactoring

- **rpc4next:** replace legacy adapters with method-specific terminals ([#626](https://github.com/watanabe-1/rpc4next/issues/626)) ([186aae1](https://github.com/watanabe-1/rpc4next/commit/186aae1fc9f00c41fed028b4b647eb21e9485e95))

## [0.12.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.11.0...rpc4next-v0.12.0) (2026-08-21)

### Features

- Add shared validation error handlers ([#546](https://github.com/watanabe-1/rpc4next/issues/546)) ([9dd6510](https://github.com/watanabe-1/rpc4next/commit/9dd651098be1679ccb7b92d2d7bdbdadae487289))
- **client:** add typed response unwrapping ([#563](https://github.com/watanabe-1/rpc4next/issues/563)) ([f434556](https://github.com/watanabe-1/rpc4next/commit/f434556fcf2513337ecd7b08d7f015c37e872109))
- **client:** add typed RPC error metadata ([#564](https://github.com/watanabe-1/rpc4next/issues/564)) ([07bd08d](https://github.com/watanabe-1/rpc4next/commit/07bd08dd4add19b728afff590d8893e250ecb2fe))
- **server:** support type-only output contracts ([#543](https://github.com/watanabe-1/rpc4next/issues/543)) ([b562927](https://github.com/watanabe-1/rpc4next/commit/b5629272fe1356b663c660151aaaf40469eb5017))

### Bug Fixes

- **build:** prevent helper code from leaking into client bundles ([#550](https://github.com/watanabe-1/rpc4next/issues/550)) ([25eba3e](https://github.com/watanabe-1/rpc4next/commit/25eba3ef9fae0fe937ba6b80f8b716a8f61e5bca))
- **client:** preserve URL structure when encoding paths ([#558](https://github.com/watanabe-1/rpc4next/issues/558)) ([c0ccbf2](https://github.com/watanabe-1/rpc4next/commit/c0ccbf21e09ca765a62aaf756d5985640361ff39))
- Preserve overridden procedure error response types ([#548](https://github.com/watanabe-1/rpc4next/issues/548)) ([e630750](https://github.com/watanabe-1/rpc4next/commit/e630750b27568f69dcffdf01906d421d75176ad8))
- **security:** harden object and path handling ([#562](https://github.com/watanabe-1/rpc4next/issues/562)) ([a4f6914](https://github.com/watanabe-1/rpc4next/commit/a4f6914808b452f2fe862d843f378c1c448e3187))
- **security:** harden untrusted input handling ([#561](https://github.com/watanabe-1/rpc4next/issues/561)) ([4a7eaad](https://github.com/watanabe-1/rpc4next/commit/4a7eaad4fa61a2d1cb4b3ce06c35e446c82febb3))
- Validate serialized cookie pairs ([#547](https://github.com/watanabe-1/rpc4next/issues/547)) ([6fa5a93](https://github.com/watanabe-1/rpc4next/commit/6fa5a93bc9456ff168bcbd18193b9592e81e9b69))

## [0.11.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.10.0...rpc4next-v0.11.0) (2026-08-18)

### Features

- **page:** Render validated inputs without handlers ([#542](https://github.com/watanabe-1/rpc4next/issues/542)) ([1464888](https://github.com/watanabe-1/rpc4next/commit/1464888ae467207affbd39f5e6fe0a2df2d9458a))

## [0.10.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.9.1...rpc4next-v0.10.0) (2026-08-14)

### Features

- **cli:** Infer page procedure query types ([#531](https://github.com/watanabe-1/rpc4next/issues/531)) ([a69136e](https://github.com/watanabe-1/rpc4next/commit/a69136eac28dd376700f104f04cd90d43683fca4))
- **server:** Add page-specific procedure helpers ([#532](https://github.com/watanabe-1/rpc4next/issues/532)) ([1150c36](https://github.com/watanabe-1/rpc4next/commit/1150c36d2b292ee0e7439c4333db425a2134f3a5))
- **server:** add procedure-backed page adapter ([#529](https://github.com/watanabe-1/rpc4next/issues/529)) ([ed98512](https://github.com/watanabe-1/rpc4next/commit/ed98512f6d68373129a2a26335ee9ccd1689cbf9))

### Bug Fixes

- **server:** Mark server entrypoint as server-only ([#533](https://github.com/watanabe-1/rpc4next/issues/533)) ([0e24eac](https://github.com/watanabe-1/rpc4next/commit/0e24eac8648c8fc1d6f62bf113cd984c27af8aee))

## [0.9.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.9.0...rpc4next-v0.9.1) (2026-08-14)

### Bug Fixes

- **client:** preserve method-specific query unions ([#521](https://github.com/watanabe-1/rpc4next/issues/521)) ([7678001](https://github.com/watanabe-1/rpc4next/commit/7678001f6f22db910c8a5b7b5634f67de495db56))
- **server:** enforce once-only procedure builder methods ([#525](https://github.com/watanabe-1/rpc4next/issues/525)) ([c8d6387](https://github.com/watanabe-1/rpc4next/commit/c8d63876b2b2931ae9ccd08cd5f1b67ee759fa55))

## [0.9.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.8.0...rpc4next-v0.9.0) (2026-08-13)

### Features

- **server:** add typed procedure error responses ([#519](https://github.com/watanabe-1/rpc4next/issues/519)) ([515430a](https://github.com/watanabe-1/rpc4next/commit/515430a2c9d20e2701e8b5a6d0edd25b274d17c9))

## [0.8.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.7.1...rpc4next-v0.8.0) (2026-08-13)

### Features

- **server:** Return method-keyed Next.js route exports ([#517](https://github.com/watanabe-1/rpc4next/issues/517)) ([0c53bfc](https://github.com/watanabe-1/rpc4next/commit/0c53bfc7b8dd50f5f2539efa3228fd2e94b9e4e7))

## [0.7.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.7.0...rpc4next-v0.7.1) (2026-08-13)

### Bug Fixes

- **client:** omit Cookie header in browser requests ([#515](https://github.com/watanabe-1/rpc4next/issues/515)) ([f78d97f](https://github.com/watanabe-1/rpc4next/commit/f78d97f27f479fe8f30149d3f18d03e7cb55d141))

## [0.7.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.6.1...rpc4next-v0.7.0) (2026-08-12)

### Features

- add procedure contract foundations ([#382](https://github.com/watanabe-1/rpc4next/issues/382)) ([3f0eb7d](https://github.com/watanabe-1/rpc4next/commit/3f0eb7d83afe75709d503a033666e37319e79df4))
- add shared baseProcedure preset example for procedure routes ([#393](https://github.com/watanabe-1/rpc4next/issues/393)) ([ae36dfb](https://github.com/watanabe-1/rpc4next/commit/ae36dfbf081aad60d47534e944eebc4080118982))
- **client:** Infer custom validation response types ([#413](https://github.com/watanabe-1/rpc4next/issues/413)) ([91b96b7](https://github.com/watanabe-1/rpc4next/commit/91b96b7a131bbb39b305b920dacd8bf818d75fbb))
- generate route contracts and require bound procedure ([#397](https://github.com/watanabe-1/rpc4next/issues/397)) ([6d1eb87](https://github.com/watanabe-1/rpc4next/commit/6d1eb8792311af7a583506444a2c83ff3b76b0d8))
- preserve shared procedure error contracts across routes and client types ([#394](https://github.com/watanabe-1/rpc4next/issues/394)) ([488bdb9](https://github.com/watanabe-1/rpc4next/commit/488bdb989feb7d4c9a1602314892c6e9d580d6c3))
- **rpc4next:** start phase 3 with procedure builder and nextRoute ([#384](https://github.com/watanabe-1/rpc4next/issues/384)) ([2132ea8](https://github.com/watanabe-1/rpc4next/commit/2132ea8ac717b49cda33f5029d7e5d08efdd17c6))
- **server:** Add Arktype and Valibot schema support ([#407](https://github.com/watanabe-1/rpc4next/issues/407)) ([a152731](https://github.com/watanabe-1/rpc4next/commit/a1527314435ac0c29cd2d4d17c6028b5a29fa8fa))
- **server:** Add configurable procedure error formatting ([#400](https://github.com/watanabe-1/rpc4next/issues/400)) ([a2a6161](https://github.com/watanabe-1/rpc4next/commit/a2a61611f283ea602792bc070312d9fcdaa23daa))
- **server:** add first-class procedure.formData support ([#398](https://github.com/watanabe-1/rpc4next/issues/398)) ([7669ce0](https://github.com/watanabe-1/rpc4next/commit/7669ce0d4327e6b898a32e9f2780d96b359f5420))
- **server:** add opt-in runtime output validation for procedures ([#395](https://github.com/watanabe-1/rpc4next/issues/395)) ([61bc70f](https://github.com/watanabe-1/rpc4next/commit/61bc70f3538a1f18e9d3822aef2138ae7f70a4f6))
- **server:** Add procedure defaults for shared onError ([#429](https://github.com/watanabe-1/rpc4next/issues/429)) ([fc39764](https://github.com/watanabe-1/rpc4next/commit/fc39764f67d26bfda705c52e86044920e23a58ee))
- **server:** Add procedure nextRoute sugar ([#428](https://github.com/watanabe-1/rpc4next/issues/428)) ([59463b4](https://github.com/watanabe-1/rpc4next/commit/59463b4953d9470d57ca4ac933076cffba79a573))
- **server:** Add procedure response helpers ([#403](https://github.com/watanabe-1/rpc4next/issues/403)) ([d80dc85](https://github.com/watanabe-1/rpc4next/commit/d80dc85bfe34d713cd0723a2888185fba5b1b974))
- **server:** Add procedure validation branching ([#401](https://github.com/watanabe-1/rpc4next/issues/401)) ([13d957b](https://github.com/watanabe-1/rpc4next/commit/13d957b5b1b0efa4a78f313344afbef936d5fc41))
- **server:** Add Standard Schema V1 procedure support ([#392](https://github.com/watanabe-1/rpc4next/issues/392)) ([5207824](https://github.com/watanabe-1/rpc4next/commit/520782476193b8c23a03009354d7dcd94036947f))
- **server:** Bind kit rpcError to error registry status ([#411](https://github.com/watanabe-1/rpc4next/issues/411)) ([075438f](https://github.com/watanabe-1/rpc4next/commit/075438fda7c67b8a28f1961c6f4a603b5489b82a))
- **server:** Validate response helper output payload ([#412](https://github.com/watanabe-1/rpc4next/issues/412)) ([4be5db6](https://github.com/watanabe-1/rpc4next/commit/4be5db60f724cff45fee3ae8d33898d0c65cec07))

### Bug Fixes

- **client:** Remove body from GET and HEAD requests ([#440](https://github.com/watanabe-1/rpc4next/issues/440)) ([27b19e1](https://github.com/watanabe-1/rpc4next/commit/27b19e1411078e53985ba51c6b542c68b57b8889))
- **client:** Support array query serialization ([#439](https://github.com/watanabe-1/rpc4next/issues/439)) ([cb8bebb](https://github.com/watanabe-1/rpc4next/commit/cb8bebb916962ceb21f381f7980e7f4de774ea2d))
- **monorepo:** Preserve raw validation error responses ([#414](https://github.com/watanabe-1/rpc4next/issues/414)) ([254ccc8](https://github.com/watanabe-1/rpc4next/commit/254ccc83ae0caaaef7d817f638a4bd3b6642b0fb))
- Preserve helper response statusText ([#416](https://github.com/watanabe-1/rpc4next/issues/416)) ([48d8603](https://github.com/watanabe-1/rpc4next/commit/48d860354ec6ec692d66206810d111ba4e40b629))
- Preserve literal output types in procedure responses ([#404](https://github.com/watanabe-1/rpc4next/issues/404)) ([cb0d051](https://github.com/watanabe-1/rpc4next/commit/cb0d0516188fed3e8123baf2626a5d21842e3eb2))
- **rpc4next:** align procedure bad-request and rpcError status contracts ([#389](https://github.com/watanabe-1/rpc4next/issues/389)) ([67d5d82](https://github.com/watanabe-1/rpc4next/commit/67d5d8275bdd87d64825ffabca0da0be7da7a5a6))
- **rpc4next:** align procedure contract typing with runtime ([#386](https://github.com/watanabe-1/rpc4next/issues/386)) ([187e5c8](https://github.com/watanabe-1/rpc4next/commit/187e5c84b6fb683db60c63bf6a76f78b3d47ae94))
- **rpc4next:** align procedure route query, error, and method typing ([#385](https://github.com/watanabe-1/rpc4next/issues/385)) ([f3cc213](https://github.com/watanabe-1/rpc4next/commit/f3cc213046e9dc55d95a142f07f052dff3dd7bff))
- **rpc4next:** guard invalid procedure methods and read request metadata from NextRequest ([#390](https://github.com/watanabe-1/rpc4next/issues/390)) ([540974e](https://github.com/watanabe-1/rpc4next/commit/540974ebbc55299ed122947c3c8c9f45c4e1e6bf))
- **rpc4next:** normalize procedure JSON errors and add error contracts ([#387](https://github.com/watanabe-1/rpc4next/issues/387)) ([b155911](https://github.com/watanabe-1/rpc4next/commit/b1559119d399ecd16e45c428e1e03edbca6057b7))
- **server:** Align procedure response helpers ([#410](https://github.com/watanabe-1/rpc4next/issues/410)) ([0a6c23b](https://github.com/watanabe-1/rpc4next/commit/0a6c23bf4afa2e77148eebe7e9969f22d4d948e5))
- Validate reflected procedure output payloads ([#419](https://github.com/watanabe-1/rpc4next/issues/419)) ([369a631](https://github.com/watanabe-1/rpc4next/commit/369a6319e832c81e0e2dcabdbdbd22ac58e665fe))

## [0.6.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.6.0...rpc4next-v0.6.1) (2026-03-16)

### Bug Fixes

- **rpc:** Clarify validation and client type helpers ([#345](https://github.com/watanabe-1/rpc4next/issues/345)) ([737ca33](https://github.com/watanabe-1/rpc4next/commit/737ca33a27bd4cb1efc326ac23b66f00c4eb6a8f))

### Reverts

- **main:** roll back to aa0e728 ([#348](https://github.com/watanabe-1/rpc4next/issues/348)) ([6436b9f](https://github.com/watanabe-1/rpc4next/commit/6436b9fede96c8df940125c7d614dcdbd9e193d3))

## [0.6.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.5.1...rpc4next-v0.6.0) (2026-03-15)

### Features

- **monorepo:** add Next 16 peer dependency support ([#337](https://github.com/watanabe-1/rpc4next/issues/337)) ([fe6e9df](https://github.com/watanabe-1/rpc4next/commit/fe6e9dfee8005b7494e2fe4200c6aae23750aa41))

## [0.5.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.5.0...rpc4next-v0.5.1) (2026-03-15)

### Bug Fixes

- **client:** Handle malformed static segments ([#310](https://github.com/watanabe-1/rpc4next/issues/310)) ([48594c6](https://github.com/watanabe-1/rpc4next/commit/48594c6c185020acfe95029744687dede3cad80b))
- **client:** Handle optional catch-all segments ([#308](https://github.com/watanabe-1/rpc4next/issues/308)) ([9d764fb](https://github.com/watanabe-1/rpc4next/commit/9d764fbf707fe1ffb8f015968eb931facad2f25d))

## [0.5.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.14...rpc4next-v0.5.0) (2026-03-04)

### Features

- **ci:** copy root files before publish ([#252](https://github.com/watanabe-1/rpc4next/issues/252)) ([408fd0c](https://github.com/watanabe-1/rpc4next/commit/408fd0c9b562d2f07a4dbf43697aae5c8e366da8))

## [0.4.14](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.13...rpc4next-v0.4.14) (2026-02-26)

### Bug Fixes

- **deps:** bump the bun group with 16 updates ([#196](https://github.com/watanabe-1/rpc4next/issues/196)) ([c2f5560](https://github.com/watanabe-1/rpc4next/commit/c2f5560c0db83baeafc9a1503cbcc48ff2300d92))

## [0.4.13](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.12...rpc4next-v0.4.13) (2026-02-23)

### Bug Fixes

- **build:** Normalize homepage field placement in package manifests ([#231](https://github.com/watanabe-1/rpc4next/issues/231)) ([2f20f6b](https://github.com/watanabe-1/rpc4next/commit/2f20f6bdaccd32c654fd85910ac52b1d6fb12956))

## [0.4.12](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.11...rpc4next-v0.4.12) (2026-02-23)

### Bug Fixes

- **build:** reorder version field in package manifests ([#227](https://github.com/watanabe-1/rpc4next/issues/227)) ([cfe7827](https://github.com/watanabe-1/rpc4next/commit/cfe7827ee5d08a791a7425b4c9ea6759e10ec05d))

## [0.4.11](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.10...rpc4next-v0.4.11) (2026-02-23)

### Bug Fixes

- **release:** align package homepage metadata ([#224](https://github.com/watanabe-1/rpc4next/issues/224)) ([be1f29c](https://github.com/watanabe-1/rpc4next/commit/be1f29c5467db2e42592f92a143c93a716fe9846))

## [0.4.10](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.9...rpc4next-v0.4.10) (2026-02-23)

### Bug Fixes

- **release:** add explicit package versions ([#221](https://github.com/watanabe-1/rpc4next/issues/221)) ([eaec4e3](https://github.com/watanabe-1/rpc4next/commit/eaec4e3b71dcc7aefc99b023dbc7b0ba584e5128))

## [0.4.9](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.8...rpc4next-v0.4.9) (2026-02-23)

### Bug Fixes

- **rpc:** Add TSDoc for catch-all key helper ([#219](https://github.com/watanabe-1/rpc4next/issues/219)) ([cc27113](https://github.com/watanabe-1/rpc4next/commit/cc27113aa8e93292ad5e410387bacb6239a83806))

## [0.4.8](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.7...rpc4next-v0.4.8) (2026-02-23)

### Bug Fixes

- Add TSDoc for isDynamic ([#217](https://github.com/watanabe-1/rpc4next/issues/217)) ([c395f28](https://github.com/watanabe-1/rpc4next/commit/c395f289ea9c3ad32da964f8d2bbf14a1319f64d))

## [0.4.7](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.6...rpc4next-v0.4.7) (2026-02-23)

### Bug Fixes

- **client:** Add createUrl TSDoc ([#214](https://github.com/watanabe-1/rpc4next/issues/214)) ([3440717](https://github.com/watanabe-1/rpc4next/commit/3440717351e36c52e229adb45d882a660f16d2af))

## [0.4.6](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.5...rpc4next-v0.4.6) (2026-02-23)

### Bug Fixes

- **client:** add TSDoc for replaceDynamicSegments ([#211](https://github.com/watanabe-1/rpc4next/issues/211)) ([5d13bd5](https://github.com/watanabe-1/rpc4next/commit/5d13bd56d6d59ef35867672020e6ed0c50a19784))

## [0.4.5](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.4...rpc4next-v0.4.5) (2026-02-23)

### Bug Fixes

- **rpc:** Add TSDoc for buildUrlSuffix ([#209](https://github.com/watanabe-1/rpc4next/issues/209)) ([6561b29](https://github.com/watanabe-1/rpc4next/commit/6561b2960316f96abc24df6e63cf777b12db2650))

## [0.4.4](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.3...rpc4next-v0.4.4) (2026-02-23)

### Bug Fixes

- **rpc:** Add TSDoc for normalizeHeaders ([#206](https://github.com/watanabe-1/rpc4next/issues/206)) ([804ec84](https://github.com/watanabe-1/rpc4next/commit/804ec84ab47781132755a429e18a02e55246c129))

## [0.4.3](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.2...rpc4next-v0.4.3) (2026-02-23)

### Bug Fixes

- **rpc:** Add TSDoc for safeDecode ([#204](https://github.com/watanabe-1/rpc4next/issues/204)) ([afce916](https://github.com/watanabe-1/rpc4next/commit/afce916473f82e886bcce3413c4b617cb9a1a6ea))

## [0.4.2](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.1...rpc4next-v0.4.2) (2026-02-23)

### Bug Fixes

- **rpc:** add TSDoc for normalizeBasePath ([#201](https://github.com/watanabe-1/rpc4next/issues/201)) ([62f93ae](https://github.com/watanabe-1/rpc4next/commit/62f93aec274af0df1777a2f1b682483d4e50f98f))

## [0.4.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-v0.4.0...rpc4next-v0.4.1) (2026-02-23)

### Bug Fixes

- **rpc:** Use arrow functions and trailing commas ([#197](https://github.com/watanabe-1/rpc4next/issues/197)) ([3d496a5](https://github.com/watanabe-1/rpc4next/commit/3d496a52d6903125418b832f070bbf4aacea878d))
