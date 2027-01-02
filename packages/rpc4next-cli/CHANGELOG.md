# Changelog

## [0.14.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.13.0...rpc4next-cli-v0.14.0) (2027-01-02)


### Features

* **openapi:** Expand contract coverage and isolate export diagnostics ([#934](https://github.com/watanabe-1/rpc4next/issues/934)) ([634143a](https://github.com/watanabe-1/rpc4next/commit/634143a195610681052cab6b1dd06254834ef193))
* **openapi:** Export OpenAPI 3.1 from selected procedure contracts ([#928](https://github.com/watanabe-1/rpc4next/issues/928)) ([3c999b7](https://github.com/watanabe-1/rpc4next/commit/3c999b76e4d5d46314b1b5fc2b304fbb63bcd7d8)), refs [#926](https://github.com/watanabe-1/rpc4next/issues/926)


### Bug Fixes

* **monorepo:** Correct CLI previews and reject lossy OpenAPI inputs ([4926228](https://github.com/watanabe-1/rpc4next/commit/4926228676d02c897e3aeee79751d3ab78cda4cf))
* **monorepo:** Guard generated outputs and align RPC response contracts ([#940](https://github.com/watanabe-1/rpc4next/issues/940)) ([f8f2324](https://github.com/watanabe-1/rpc4next/commit/f8f232460e6f8361e718adc4efb1f831f359b893))
* **monorepo:** Harden CLI output checks, error logs and CI permissions ([#937](https://github.com/watanabe-1/rpc4next/issues/937)) ([1d8e9b6](https://github.com/watanabe-1/rpc4next/commit/1d8e9b65d0ae80849bff5dbecb1a97bb7ef0bfb0))
* **monorepo:** Preserve consumer types and validate CLI configuration ([#929](https://github.com/watanabe-1/rpc4next/issues/929)) ([56c1e01](https://github.com/watanabe-1/rpc4next/commit/56c1e0183b074a921dbc27c21c45b2cc6ed04b7a))
* **monorepo:** Protect handwritten files and clarify E2E server setup ([e46f07c](https://github.com/watanabe-1/rpc4next/commit/e46f07cef5b2774040d04b62a86f645cc3b5684f))

## [0.13.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.12.2...rpc4next-cli-v0.13.0) (2026-12-05)

### Features

- **client:** Support file-specific page tests ([#781](https://github.com/watanabe-1/rpc4next/issues/781)) ([c8c1c3c](https://github.com/watanabe-1/rpc4next/commit/c8c1c3cedd40c6266c6dd7691cc93dd8373a80fb))

### Bug Fixes

- **cli:** Accept child directory names starting with two dots ([#841](https://github.com/watanabe-1/rpc4next/issues/841)) ([531b0cb](https://github.com/watanabe-1/rpc4next/commit/531b0cb2835dbbb4f189603656b3e10e9916cb82))
- **cli:** Clean up moved contracts in watch mode ([#808](https://github.com/watanabe-1/rpc4next/issues/808)) ([6656679](https://github.com/watanabe-1/rpc4next/commit/66566796959871a4e32eac814fc6786711f66bff))
- **cli:** Create missing output directories ([#861](https://github.com/watanabe-1/rpc4next/issues/861)) ([c937489](https://github.com/watanabe-1/rpc4next/commit/c9374898abbfe5b4ff06ca65f146dd38c7b5eb47))
- **cli:** Make generated output independent of locale ([#811](https://github.com/watanabe-1/rpc4next/issues/811)) ([652f9f6](https://github.com/watanabe-1/rpc4next/commit/652f9f610e80ca3c83c82b0824ef99d1486e37e1))
- **cli:** Preserve the existing App Router directory during init ([#826](https://github.com/watanabe-1/rpc4next/issues/826)) ([7945d8f](https://github.com/watanabe-1/rpc4next/commit/7945d8f9211e31ffdb76239007f4149888bc6753))
- **cli:** Protect current outputs from stale contract cleanup ([#815](https://github.com/watanabe-1/rpc4next/issues/815)) ([c46cc16](https://github.com/watanabe-1/rpc4next/commit/c46cc16589e8c633110f37c199cd659c8beb4843))
- **cli:** Reject hardlinked generation targets ([#840](https://github.com/watanabe-1/rpc4next/issues/840)) ([0e0a221](https://github.com/watanabe-1/rpc4next/commit/0e0a221de1b805c52fe2c77454488ab518a1eb38))
- **cli:** Warn about wildcard route exports ([#794](https://github.com/watanabe-1/rpc4next/issues/794)) ([5000ded](https://github.com/watanabe-1/rpc4next/commit/5000ded83ac990b4e469d80b615ae51393dcc183))

## [0.12.2](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.12.1...rpc4next-cli-v0.12.2) (2026-11-25)

### Bug Fixes

- **cli:** Detect exported HTTP methods with Oxc ([#724](https://github.com/watanabe-1/rpc4next/issues/724)) ([62e7865](https://github.com/watanabe-1/rpc4next/commit/62e7865127d7e5706c0c0f2ed9e87719e6567cb2))
- **cli:** Detect Query exports using syntax trees ([#732](https://github.com/watanabe-1/rpc4next/issues/732)) ([aa2fb58](https://github.com/watanabe-1/rpc4next/commit/aa2fb58231ddf367a19625dd8c4e0fb65a981064))
- **cli:** Escape reserved static route names ([#738](https://github.com/watanabe-1/rpc4next/issues/738)) ([1aba013](https://github.com/watanabe-1/rpc4next/commit/1aba013f18cc5e9a8dda260bd6353d203cc191cf))
- **cli:** Escape static then route keys ([#730](https://github.com/watanabe-1/rpc4next/issues/730)) ([48ac0f7](https://github.com/watanabe-1/rpc4next/commit/48ac0f7744c0f998d96e3a5ccd33ac12cad25c3e))
- **cli:** Prevent overwriting handwritten generation targets ([#715](https://github.com/watanabe-1/rpc4next/issues/715)) ([6e65c36](https://github.com/watanabe-1/rpc4next/commit/6e65c3613491d7a12d6bf22d94d9577d0740bd2e))
- **cli:** Resolve intercepting route contract paths ([#728](https://github.com/watanabe-1/rpc4next/issues/728)) ([003b67b](https://github.com/watanabe-1/rpc4next/commit/003b67bd38779efb930694ba5328cf5d456be7ed))
- **cli:** Return failure when watch initialization fails ([#733](https://github.com/watanabe-1/rpc4next/issues/733)) ([9a9daed](https://github.com/watanabe-1/rpc4next/commit/9a9daed5da4b10944e81c8f6a5ec0816e9f8962e))
- **cli:** Verify and support Bun runtime ([#740](https://github.com/watanabe-1/rpc4next/issues/740)) ([e83ad6f](https://github.com/watanabe-1/rpc4next/commit/e83ad6f4fa4da6371a4e0215b7d6ae58e4d0d81f))

## [0.12.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.12.0...rpc4next-cli-v0.12.1) (2026-11-15)

### Bug Fixes

- **client:** Encode static route segments without double encoding ([#707](https://github.com/watanabe-1/rpc4next/issues/707)) ([057d1fa](https://github.com/watanabe-1/rpc4next/commit/057d1fa8a369d421874c2a0f115faad0ca50d393))
- **client:** Preserve parameter names and encoded path boundaries ([#704](https://github.com/watanabe-1/rpc4next/issues/704)) ([3016687](https://github.com/watanabe-1/rpc4next/commit/301668738d06bc2a0b3af9f271bd8704bd0ff3b1))
- **client:** Preserve underscored dynamic parameter names ([#712](https://github.com/watanabe-1/rpc4next/issues/712)) ([ca8e60f](https://github.com/watanabe-1/rpc4next/commit/ca8e60f16d875bbff942a0aa2d1628ba6599d86c))
- **cli:** Merge shared route paths across route groups ([#700](https://github.com/watanabe-1/rpc4next/issues/700)) ([40d16b0](https://github.com/watanabe-1/rpc4next/commit/40d16b06c4775b1e9317399280b06ff1c37803c2))
- **server:** Preserve static page route segments ([#713](https://github.com/watanabe-1/rpc4next/issues/713)) ([647f7a7](https://github.com/watanabe-1/rpc4next/commit/647f7a7acbd5bb06902a192408eaa3f582b6d2ed))

## [0.12.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.11.0...rpc4next-cli-v0.12.0) (2026-10-13)

### ⚠ BREAKING CHANGES

- **rpc4next-cli:** generate route contracts with separated public types ([#653](https://github.com/watanabe-1/rpc4next/issues/653))
- **rpc4next:** Generated types have moved to dedicated subpaths.

### Code Refactoring

- **rpc4next-cli:** generate route contracts with separated public types ([#653](https://github.com/watanabe-1/rpc4next/issues/653)) ([cfeabdf](https://github.com/watanabe-1/rpc4next/commit/cfeabdf850eab51bfe1c0c063be40ceb128ef900))
- **rpc4next:** separate generated types from public APIs ([#653](https://github.com/watanabe-1/rpc4next/issues/653)) ([cfeabdf](https://github.com/watanabe-1/rpc4next/commit/cfeabdf850eab51bfe1c0c063be40ceb128ef900))

## [0.11.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.10.0...rpc4next-cli-v0.11.0) (2026-10-12)

### Features

- Add page procedure testing support ([#643](https://github.com/watanabe-1/rpc4next/issues/643)) ([c55a569](https://github.com/watanabe-1/rpc4next/commit/c55a5690d6feea3c874b523cf1a58119af319c7f))

## [0.10.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.9.0...rpc4next-cli-v0.10.0) (2026-10-11)

### Features

- Add typed RPC test client with generated route manifests ([#635](https://github.com/watanabe-1/rpc4next/issues/635)) ([3d7af80](https://github.com/watanabe-1/rpc4next/commit/3d7af80edf9b9cc072fad35a954ed2512ecfcc56))
- **cli:** Support custom test route manifest output paths ([#638](https://github.com/watanabe-1/rpc4next/issues/638)) ([cc3df8d](https://github.com/watanabe-1/rpc4next/commit/cc3df8d8f3606eab1d577f228c9179d7af93b978))
- **rpc4next:** Introduce route and page procedure factories ([#630](https://github.com/watanabe-1/rpc4next/issues/630)) ([e752cec](https://github.com/watanabe-1/rpc4next/commit/e752cec41a8a420520c79fee985138ffb9c07918))

### Bug Fixes

- **cli:** Add generated marker to path structure output ([#639](https://github.com/watanabe-1/rpc4next/issues/639)) ([9470cbe](https://github.com/watanabe-1/rpc4next/commit/9470cbe6c7994ae35aa74e66deb767391fc3d97d))
- **cli:** Exclude bundle leak sentinels from generated manifests ([#637](https://github.com/watanabe-1/rpc4next/issues/637)) ([67fb0d5](https://github.com/watanabe-1/rpc4next/commit/67fb0d515f81f0c8482c83adc93627aa65155a81))
- **cli:** Prevent test route manifests from leaking into client bundles ([#636](https://github.com/watanabe-1/rpc4next/issues/636)) ([b6d1dac](https://github.com/watanabe-1/rpc4next/commit/b6d1dac5dd3a7d58e5292cd54e4f39031639ed54))

## [0.9.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.8.2...rpc4next-cli-v0.9.0) (2026-10-09)

### ⚠ BREAKING CHANGES

- **rpc4next:** The public nextRoute export and the .nextRoute() and .nextPage() terminal APIs have been removed. Consumers must migrate to the new method-specific terminals and .page().

### Features

- **cli:** add generated files check mode ([#573](https://github.com/watanabe-1/rpc4next/issues/573)) ([397f31c](https://github.com/watanabe-1/rpc4next/commit/397f31ccd8be0ec79d174a964c52d0f77b994ed6))
- **cli:** add init command ([#578](https://github.com/watanabe-1/rpc4next/issues/578)) ([da3ba3d](https://github.com/watanabe-1/rpc4next/commit/da3ba3d87d910d005c3afb94b2c92e34b14b11f5))
- **client:** detect generated schema version mismatches ([#572](https://github.com/watanabe-1/rpc4next/issues/572)) ([6f78003](https://github.com/watanabe-1/rpc4next/commit/6f78003935be09af8b83a918e75c6bc2d2d3c0a8))
- **errors:** add project error catalogs ([#579](https://github.com/watanabe-1/rpc4next/issues/579)) ([0cbb3d7](https://github.com/watanabe-1/rpc4next/commit/0cbb3d7c8afca98ceb83595569133fb78805879c))
- Infer page query types from searchParams props ([#627](https://github.com/watanabe-1/rpc4next/issues/627)) ([1923b30](https://github.com/watanabe-1/rpc4next/commit/1923b3075833e4ae5610f461afde395ae0cb774e))

### Code Refactoring

- **rpc4next:** replace legacy adapters with method-specific terminals ([#626](https://github.com/watanabe-1/rpc4next/issues/626)) ([186aae1](https://github.com/watanabe-1/rpc4next/commit/186aae1fc9f00c41fed028b4b647eb21e9485e95))

## [0.8.2](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.8.1...rpc4next-cli-v0.8.2) (2026-08-21)

### Bug Fixes

- **security:** harden object and path handling ([#562](https://github.com/watanabe-1/rpc4next/issues/562)) ([a4f6914](https://github.com/watanabe-1/rpc4next/commit/a4f6914808b452f2fe862d843f378c1c448e3187))
- **security:** harden untrusted input handling ([#561](https://github.com/watanabe-1/rpc4next/issues/561)) ([4a7eaad](https://github.com/watanabe-1/rpc4next/commit/4a7eaad4fa61a2d1cb4b3ce06c35e446c82febb3))

## [0.8.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.8.0...rpc4next-cli-v0.8.1) (2026-08-18)

### Bug Fixes

- **cli:** escape generated literals and validate params file ([#535](https://github.com/watanabe-1/rpc4next/issues/535)) ([ed43cd3](https://github.com/watanabe-1/rpc4next/commit/ed43cd31488b69354493273970b909179478ed91))

## [0.8.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.7.0...rpc4next-cli-v0.8.0) (2026-08-14)

### Features

- **cli:** Infer page procedure query types ([#531](https://github.com/watanabe-1/rpc4next/issues/531)) ([a69136e](https://github.com/watanabe-1/rpc4next/commit/a69136eac28dd376700f104f04cd90d43683fca4))

## [0.7.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.6.0...rpc4next-cli-v0.7.0) (2026-08-12)

### Features

- generate route contracts and require bound procedure ([#397](https://github.com/watanabe-1/rpc4next/issues/397)) ([6d1eb87](https://github.com/watanabe-1/rpc4next/commit/6d1eb8792311af7a583506444a2c83ff3b76b0d8))

### Bug Fixes

- **cli:** Cancel debounced generate on cleanup ([#474](https://github.com/watanabe-1/rpc4next/issues/474)) ([d1fd41a](https://github.com/watanabe-1/rpc4next/commit/d1fd41a18d47425b578dcf4fdee5570dfec93588))
- **cli:** Clean up watcher signal listeners ([#462](https://github.com/watanabe-1/rpc4next/issues/462)) ([8e12d64](https://github.com/watanabe-1/rpc4next/commit/8e12d641b76fa9ac2f19cda88541c3c57406cbce))
- **cli:** clear fired debounce timer ([#461](https://github.com/watanabe-1/rpc4next/issues/461)) ([6c2d7f7](https://github.com/watanabe-1/rpc4next/commit/6c2d7f75e6bfd6f63d0e25b550dbe98f24e6a7cf))
- **cli:** Clear scan caches after non-watch generation ([#463](https://github.com/watanabe-1/rpc4next/issues/463)) ([4e93565](https://github.com/watanabe-1/rpc4next/commit/4e93565430b56a280f1af4ac6f87360363a185b4))
- **cli:** Clear scan caches on watcher close ([#464](https://github.com/watanabe-1/rpc4next/issues/464)) ([599b9b3](https://github.com/watanabe-1/rpc4next/commit/599b9b3d929d8577b49682fdc605428191e60c87))
- **cli:** Contain debounce callback rejections ([#476](https://github.com/watanabe-1/rpc4next/issues/476)) ([8863980](https://github.com/watanabe-1/rpc4next/commit/88639806336106884f9a61f1a73ae244531a4fd7))
- **cli:** Detect typed route exports ([#477](https://github.com/watanabe-1/rpc4next/issues/477)) ([89d1d67](https://github.com/watanabe-1/rpc4next/commit/89d1d67b63dcc5ecd14b9fa18a9c21788ab73645))
- **cli:** Isolate scan cache by context ([#431](https://github.com/watanabe-1/rpc4next/issues/431)) ([384cece](https://github.com/watanabe-1/rpc4next/commit/384cece9771808586dee9e4107d347aff9e4aafa))
- **cli:** Normalize route contract pathnames ([#453](https://github.com/watanabe-1/rpc4next/issues/453)) ([31751d8](https://github.com/watanabe-1/rpc4next/commit/31751d8ab71bcdf94c19ba0e88db623ac110c1b0))
- **cli:** Remove stale generated params files ([#454](https://github.com/watanabe-1/rpc4next/issues/454)) ([7e52f96](https://github.com/watanabe-1/rpc4next/commit/7e52f96e62d30b1871574ba116e1d0b54beab151))

## [0.6.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.5.0...rpc4next-cli-v0.6.0) (2026-03-15)

### Features

- **monorepo:** add Next 16 peer dependency support ([#337](https://github.com/watanabe-1/rpc4next/issues/337)) ([fe6e9df](https://github.com/watanabe-1/rpc4next/commit/fe6e9dfee8005b7494e2fe4200c6aae23750aa41))

## [0.5.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.4.0...rpc4next-cli-v0.5.0) (2026-03-15)

### Features

- **cli:** Flatten parallel routes in path structure ([#334](https://github.com/watanabe-1/rpc4next/issues/334)) ([e7063b6](https://github.com/watanabe-1/rpc4next/commit/e7063b6656ddc37a022be5ed83ab17d32c35c72e))

## [0.4.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.3.2...rpc4next-cli-v0.4.0) (2026-03-15)

### Features

- **cli:** Add rpc4next config file support ([#325](https://github.com/watanabe-1/rpc4next/issues/325)) ([1361935](https://github.com/watanabe-1/rpc4next/commit/13619359ab35405566b920d8837978a9a58745e1))

### Bug Fixes

- **cli:** Handle params in intercepting routes ([#303](https://github.com/watanabe-1/rpc4next/issues/303)) ([3b32c7b](https://github.com/watanabe-1/rpc4next/commit/3b32c7b7c8e4793b81f283ab906bed6d4a52a9a8))
- **cli:** Hide internal route branches from path structure ([#318](https://github.com/watanabe-1/rpc4next/issues/318)) ([668c231](https://github.com/watanabe-1/rpc4next/commit/668c231157036c6d13cd86b9eb27dee77334893c))

## [0.3.2](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.3.1...rpc4next-cli-v0.3.2) (2026-03-13)

### Bug Fixes

- **cli:** Preserve public routes and decode segments ([#297](https://github.com/watanabe-1/rpc4next/issues/297)) ([7c81120](https://github.com/watanabe-1/rpc4next/commit/7c81120258715a5bc1cbb9c46f1de4518dc56c3d))

## [0.3.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.3.0...rpc4next-cli-v0.3.1) (2026-03-11)

### Bug Fixes

- **monorepo:** Restore packages filter path in scripts ([#284](https://github.com/watanabe-1/rpc4next/issues/284)) ([f0d75ad](https://github.com/watanabe-1/rpc4next/commit/f0d75ad57aa9379caaebbbb0aae8dc93a7892b79))

## [0.3.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.2.0...rpc4next-cli-v0.3.0) (2026-03-04)

### Features

- **ci:** copy root files before publish ([#252](https://github.com/watanabe-1/rpc4next/issues/252)) ([408fd0c](https://github.com/watanabe-1/rpc4next/commit/408fd0c9b562d2f07a4dbf43697aae5c8e366da8))

## [0.2.0](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.5...rpc4next-cli-v0.2.0) (2026-03-03)

### Features

- **cli:** remove commander dependency ([#248](https://github.com/watanabe-1/rpc4next/issues/248)) ([9aa5833](https://github.com/watanabe-1/rpc4next/commit/9aa5833db0b0066e43c041cd4a3d133651f09384))

## [0.1.5](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.4...rpc4next-cli-v0.1.5) (2026-02-26)

### Bug Fixes

- **cli:** Handle grouped route child path structure ([#240](https://github.com/watanabe-1/rpc4next/issues/240)) ([cc09914](https://github.com/watanabe-1/rpc4next/commit/cc09914674913fb9ce5ee7fc831c235161330db9))
- **deps:** bump the bun group with 16 updates ([#196](https://github.com/watanabe-1/rpc4next/issues/196)) ([c2f5560](https://github.com/watanabe-1/rpc4next/commit/c2f5560c0db83baeafc9a1503cbcc48ff2300d92))

## [0.1.4](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.3...rpc4next-cli-v0.1.4) (2026-02-23)

### Bug Fixes

- **build:** Normalize homepage field placement in package manifests ([#231](https://github.com/watanabe-1/rpc4next/issues/231)) ([2f20f6b](https://github.com/watanabe-1/rpc4next/commit/2f20f6bdaccd32c654fd85910ac52b1d6fb12956))

## [0.1.3](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.2...rpc4next-cli-v0.1.3) (2026-02-23)

### Bug Fixes

- **build:** reorder version field in package manifests ([#227](https://github.com/watanabe-1/rpc4next/issues/227)) ([cfe7827](https://github.com/watanabe-1/rpc4next/commit/cfe7827ee5d08a791a7425b4c9ea6759e10ec05d))

## [0.1.2](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.1...rpc4next-cli-v0.1.2) (2026-02-23)

### Bug Fixes

- **release:** align package homepage metadata ([#224](https://github.com/watanabe-1/rpc4next/issues/224)) ([be1f29c](https://github.com/watanabe-1/rpc4next/commit/be1f29c5467db2e42592f92a143c93a716fe9846))

## [0.1.1](https://github.com/watanabe-1/rpc4next/compare/rpc4next-cli-v0.1.0...rpc4next-cli-v0.1.1) (2026-02-23)

### Bug Fixes

- **release:** add explicit package versions ([#221](https://github.com/watanabe-1/rpc4next/issues/221)) ([eaec4e3](https://github.com/watanabe-1/rpc4next/commit/eaec4e3b71dcc7aefc99b023dbc7b0ba584e5128))
