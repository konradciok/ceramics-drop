# Changelog

## [0.22.0](https://github.com/konradciok/ceramics-drop/compare/v0.21.0...v0.22.0) (2026-12-14)


### Features

* **admin:** printable one-page order sheet ([99e9306](https://github.com/konradciok/ceramics-drop/commit/99e93067cc9690ef19726541685acb38dbb37114))
* **admin:** printable one-page order sheet ([9050b29](https://github.com/konradciok/ceramics-drop/commit/9050b29a8f05e8b59ad6d75f573e4c9153e4863a))
* **analytics:** Clarity funnel events and PII masking ([#477](https://github.com/konradciok/ceramics-drop/issues/477)) ([47c2654](https://github.com/konradciok/ceramics-drop/commit/47c26542c093743fdb31ca853fa3fa31a30d97d5))
* **cart:** add-ons for the same parcel ([#472](https://github.com/konradciok/ceramics-drop/issues/472)) ([ae8de29](https://github.com/konradciok/ceramics-drop/commit/ae8de29725c33c7d988bf6e7f6b4c6e583005d48))
* **cart:** turn on the free-shipping threshold ([#474](https://github.com/konradciok/ceramics-drop/issues/474)) ([05c0a40](https://github.com/konradciok/ceramics-drop/commit/05c0a408665a9a8804e1a7cf1473942a71a0566a))
* **checkout:** free-shipping threshold engine (dark) ([#473](https://github.com/konradciok/ceramics-drop/issues/473)) ([e710319](https://github.com/konradciok/ceramics-drop/commit/e7103199403c843446240e46c1a5e532fedc88d4))
* **home:** Instagram grid with a follow button above the contact band ([0124ee0](https://github.com/konradciok/ceramics-drop/commit/0124ee0982df6bb4012f306dcc07a6b13e8983e6))
* **home:** Instagram grid with a follow button above the contact band ([fe6a52a](https://github.com/konradciok/ceramics-drop/commit/fe6a52a642ac754b8b58928eb53f2ba2342ac15f))
* **shipping:** price lockers in three zones (6 / 10 / 15 EUR) ([575b711](https://github.com/konradciok/ceramics-drop/commit/575b7110edeafaafe640dd4edc4c4c785a6ea79a))
* **shipping:** price lockers in three zones (6 / 10 / 15 EUR) ([b00ff9b](https://github.com/konradciok/ceramics-drop/commit/b00ff9bd5049227f6ecf281b978aed3720f7401e))
* **shop:** show the next-drop signup and archive pieces on /sklep between drops ([a0809e3](https://github.com/konradciok/ceramics-drop/commit/a0809e308080c7c04416c94113f8016118968a7d))
* **shop:** show the next-drop signup and archive pieces on /sklep between drops ([7125d4b](https://github.com/konradciok/ceramics-drop/commit/7125d4bb4d255a212a004a30c15902bc2e5daa27))
* **shop:** show the next-drop signup and archive pieces on collection pages between drops ([4d70e90](https://github.com/konradciok/ceramics-drop/commit/4d70e90428c199bc322e20aa6f33408c3bd6aa0c))
* **shop:** show the next-drop signup and archive pieces on collection pages between drops ([8829dc1](https://github.com/konradciok/ceramics-drop/commit/8829dc1d948286fe9fbe6e781ab131296d841333))


### Bug Fixes

* **admin:** order sheet uses the published catalogue, skips gift cards, prints once ([79432db](https://github.com/konradciok/ceramics-drop/commit/79432dbb7f3fcf000aa002c9e6f43ec2cc040898))
* **cart:** a failed P24/Bizum redirect no longer drops the pieces as sold ([#487](https://github.com/konradciok/ceramics-drop/issues/487)) ([6b15b4e](https://github.com/konradciok/ceramics-drop/commit/6b15b4edb5344ebbe4cf190219fa3a43aab1d6a0))
* **checkout:** let the pickup-point maps use the buyer's location ([fefdd46](https://github.com/konradciok/ceramics-drop/commit/fefdd469c420352f7907fe593e1f2bf9a457bee6))
* **checkout:** let the pickup-point maps use the buyer's location ([bec209e](https://github.com/konradciok/ceramics-drop/commit/bec209e85ca8c3e42a4acf631a08fe20b681108e))
* **cron:** rotate already-alerted orders past unalerted ones in the sweep ([0d90b34](https://github.com/konradciok/ceramics-drop/commit/0d90b34147ac486d72fe86122c53a7b049380bad))
* **cron:** rotate the abandoned-sweep batch by last expiry attempt ([f434dbd](https://github.com/konradciok/ceramics-drop/commit/f434dbd4e252ade8375eedfa92ec527c9f53bf7e))
* **cron:** sort refund-pending orders after expirable ones in the sweep ([247113f](https://github.com/konradciok/ceramics-drop/commit/247113f396454585db6036ac1c02e10eec04732f))
* **docs:** drop a one-off shipping export and guard data files ([#478](https://github.com/konradciok/ceramics-drop/issues/478)) ([161bb15](https://github.com/konradciok/ceramics-drop/commit/161bb151df028f97a1daafd9c88227b7dad6fa1e))
* **gift-cards:** a reload no longer locks the card and pieces for an hour ([#488](https://github.com/konradciok/ceramics-drop/issues/488)) ([560b425](https://github.com/konradciok/ceramics-drop/commit/560b4259a795545017ea8b5ac34c1ff98b55a5f6))
* **gift-cards:** a Resend Events failure no longer blocks paid-order work ([#485](https://github.com/konradciok/ceramics-drop/issues/485)) ([f56c089](https://github.com/konradciok/ceramics-drop/commit/f56c08933affe239d6e2dcca9eed6b6a51dd56a4))
* **gift-cards:** settle sells only the order's line items ([#480](https://github.com/konradciok/ceramics-drop/issues/480)) ([bb1fead](https://github.com/konradciok/ceramics-drop/commit/bb1fead55cbcb321260f35889afc8838aee2baa5))
* **home:** remove the editorial image section from the homepage ([7d66891](https://github.com/konradciok/ceramics-drop/commit/7d66891e93a7d2b2269cb9da64a746aa4b0add2e))
* **home:** remove the editorial image section from the homepage ([8fb2b29](https://github.com/konradciok/ceramics-drop/commit/8fb2b29b66cb7e19a455e49d2fd05bf8fff1e273))
* keep the whole quick-view card visible on desktop and phones ([#470](https://github.com/konradciok/ceramics-drop/issues/470)) ([b27ab76](https://github.com/konradciok/ceramics-drop/commit/b27ab7611b0a661afb96879d79ead420a34f7b72))
* **sentry:** drop browser errors raised entirely by injected scripts ([311bd3c](https://github.com/konradciok/ceramics-drop/commit/311bd3c83974d01e574fcc061501ac3d3acd09de))
* **sentry:** drop browser errors raised entirely by injected scripts ([9b24675](https://github.com/konradciok/ceramics-drop/commit/9b24675e04b5750e91d5e711694f0fd145b7f0e7))
* **sentry:** scrub Cloudflare Access headers from captured requests ([#483](https://github.com/konradciok/ceramics-drop/issues/483)) ([da1da67](https://github.com/konradciok/ceramics-drop/commit/da1da67d63b7cb183eb08eaa5b4a02e16630e847))
* **shipping:** alert when the carrier refuses a Sendcloud parcel ([1f4db30](https://github.com/konradciok/ceramics-drop/commit/1f4db3070dcb0feb3ee090db0126ff7653b484b7))
* **shipping:** alert when the carrier refuses a Sendcloud parcel ([1959b25](https://github.com/konradciok/ceramics-drop/commit/1959b2562d08e56b28bdbdb0c20c34b6abb8666e))
* **shipping:** recognise every refused Sendcloud parcel when cancelling ([9c004d6](https://github.com/konradciok/ceramics-drop/commit/9c004d6d12a266684a05756d6703dd7eadde9357))
* **shop:** read the sale-state failure directly on /sklep ([9baa8f6](https://github.com/konradciok/ceramics-drop/commit/9baa8f65ad8a9a54a12b4bc53b88b85caa7e0eb6))
* stop announcing a drop that has ended ([64346d0](https://github.com/konradciok/ceramics-drop/commit/64346d05a8db44239180d00935a8fb77e0d2e78c))
* stop announcing a drop that has ended ([4c4791e](https://github.com/konradciok/ceramics-drop/commit/4c4791ea08533bb789d5f9b406c15296ff2ca4fe))
* **webhook:** keep shipped pieces off sale after a refund or lost dispute ([#486](https://github.com/konradciok/ceramics-drop/issues/486)) ([b517186](https://github.com/konradciok/ceramics-drop/commit/b517186d96086e86a1859afea4aefd002350010f))
* **webhook:** retry a canceled-PI hold release when the order lookup fails ([3cc1f47](https://github.com/konradciok/ceramics-drop/commit/3cc1f47fdd4c423c4e505d781512bb180f0edac3))
* **webhook:** retry a canceled-PI hold release when the order lookup fails ([ea21ea5](https://github.com/konradciok/ceramics-drop/commit/ea21ea5c9bb6a2b82aac2c5f9b7f5c6df02859ee))
* **webhook:** stamp order emails after sending, not before ([#484](https://github.com/konradciok/ceramics-drop/issues/484)) ([24afc64](https://github.com/konradciok/ceramics-drop/commit/24afc6494d8be808a975a27bfd8d41f12e1dbe1a))
* **webhook:** throw when the under-fulfilment failed flip errors ([#479](https://github.com/konradciok/ceramics-drop/issues/479)) ([f2a0317](https://github.com/konradciok/ceramics-drop/commit/f2a031701dbfa04337d4b83272c9fe4a945a2623))

## [0.21.0](https://github.com/konradciok/ceramics-drop/compare/v0.20.0...v0.21.0) (2026-11-29)


### Features

* add delivery country, shipping channel and point columns to orders ([74be4f2](https://github.com/konradciok/ceramics-drop/commit/74be4f264bd9d1668d702af9bb21044bd4099332))
* add delivery country, shipping channel and point columns to orders ([4df915e](https://github.com/konradciok/ceramics-drop/commit/4df915e3a585a7c7952b03b83a99660e8d5c4368))
* add the lockers shipping-rate resource (zones Spain / rest) ([7a929fd](https://github.com/konradciok/ceramics-drop/commit/7a929fddc84526b9bc38b5b42ea021144c3d8919))
* add the lockers shipping-rate resource (zones Spain / rest) ([bd5a434](https://github.com/konradciok/ceramics-drop/commit/bd5a4343edc12cc3f1ee942cd73f55300f1df88d))
* cart details — undo remove, email-domain hint, phone prefix, native radios ([e80a46f](https://github.com/konradciok/ceramics-drop/commit/e80a46fd54bd05a8e4c5355aa3af3f5849a76ea6))
* cart details — undo remove, email-domain hint, phone prefix, native radios ([e5e14c8](https://github.com/konradciok/ceramics-drop/commit/e5e14c876213326d898a750a1b57a3b3b242f230))
* **catalog:** withdraw medium/large vases and large/wavy bowls from sale ([070db74](https://github.com/konradciok/ceramics-drop/commit/070db74ac012d5174c0de271f72c32a74ffb917d))
* **catalog:** withdraw medium/large vases and large/wavy bowls from sale ([8a63cac](https://github.com/konradciok/ceramics-drop/commit/8a63cacea2d9b9c568c146ccb6db5377981a424a))
* charge and show the locker price from the lockers zone table ([4599f79](https://github.com/konradciok/ceramics-drop/commit/4599f796e643587b213e295656235c7d81e2490c))
* charge and show the locker price from the lockers zone table ([b530b56](https://github.com/konradciok/ceramics-drop/commit/b530b56a25573cd5517a4a5b38cbac30af837b7f))
* compact phone cart with a folding summary and a fixed pay bar ([1136849](https://github.com/konradciok/ceramics-drop/commit/1136849548396c56910e7d69e27b8a8a0bb69cfa))
* compact phone cart with a folding summary and a fixed pay bar ([19e9e5d](https://github.com/konradciok/ceramics-drop/commit/19e9e5d67f2202db5ddb8120cc75218bdd13b2e6))
* delivery country select and Sendcloud point picker at checkout ([b34948b](https://github.com/konradciok/ceramics-drop/commit/b34948be761da40636fe04c679248a25940b60f6))
* delivery country select and Sendcloud point picker at checkout ([9a62b20](https://github.com/konradciok/ceramics-drop/commit/9a62b20c709548d8b925e7e61516dbcfd13d9841))
* drop-list signup on sold PDPs, the thank-you page and the home hero ([e3681f0](https://github.com/konradciok/ceramics-drop/commit/e3681f0486076855509e6ab97606bcea945ab8ca))
* drop-list signup on sold PDPs, the thank-you page and the home hero ([8c55be0](https://github.com/konradciok/ceramics-drop/commit/8c55be02fcff0c743873ddb0738c5ce6c0d98459))
* edit delivery details from the payment step ([5ee7a4f](https://github.com/konradciok/ceramics-drop/commit/5ee7a4f9639a3f9968e403cd41d760cbbd956395))
* edit delivery details from the payment step ([e35a439](https://github.com/konradciok/ceramics-drop/commit/e35a439512f98ee619c4c0a1250d69bd0f8b1fde))
* field-level checkout funnel events ([b09f67a](https://github.com/konradciok/ceramics-drop/commit/b09f67a4a3ba1eb33ecf27fc2e89fbf90e88c343))
* field-level checkout funnel events ([bb569a8](https://github.com/konradciok/ceramics-drop/commit/bb569a85d963bdd3bd71ac35953419bac74e03a5))
* inline delivery-form validation instead of a disabled pay button ([714b22b](https://github.com/konradciok/ceramics-drop/commit/714b22b699cc6779a2f73abe2d60fd49c04ed59e))
* inline delivery-form validation instead of a disabled pay button ([1f7ca40](https://github.com/konradciok/ceramics-drop/commit/1f7ca40d097215a03a3af482876c58d04923f005))
* keep sold drop pieces visible at the end of each family ([95702de](https://github.com/konradciok/ceramics-drop/commit/95702de04ff5880439d89bdfc837735753789a8c))
* keep sold drop pieces visible at the end of each family ([1395d6b](https://github.com/konradciok/ceramics-drop/commit/1395d6b53a7c9f245a7dfe1ec9ebaa87f2c49066))
* label the showroom nav item as an archive and point it at the shop ([be0b05f](https://github.com/konradciok/ceramics-drop/commit/be0b05f5d1ca653f1576a8b9843bb782873eb59d))
* label the showroom nav item as an archive and point it at the shop ([219286a](https://github.com/konradciok/ceramics-drop/commit/219286aeaddc13f963f8369704d59f049ff01511))
* let visitors change or withdraw cookie consent ([#463](https://github.com/konradciok/ceramics-drop/issues/463)) ([85aad35](https://github.com/konradciok/ceramics-drop/commit/85aad35e37e818c0d6815e9248822eac5c3618f3))
* Meta catalogue feed for ceramics on sale ([70be88a](https://github.com/konradciok/ceramics-drop/commit/70be88a89ebf31c203591d8d3e1627b09cabfcd1))
* Meta catalogue feed for ceramics on sale ([f3396e0](https://github.com/konradciok/ceramics-drop/commit/f3396e0a6a6ba7d16a6534e369e529d25a114fcc))
* name the visitor's delivery country and price on the PDP, per parcel ([3396621](https://github.com/konradciok/ceramics-drop/commit/3396621d972ac9da773601a965473daf59ea7580))
* name the visitor's delivery country and price on the PDP, per parcel (T6) ([472dbbf](https://github.com/konradciok/ceramics-drop/commit/472dbbf0d21048019681688ab2e7298ed30a3240))
* open the parcel-locker map as a full-screen sheet on phones ([8e1ab00](https://github.com/konradciok/ceramics-drop/commit/8e1ab00fe51189af9a2af6da7d795d2317c6d935))
* open the parcel-locker map as a full-screen sheet on phones ([24f9c04](https://github.com/konradciok/ceramics-drop/commit/24f9c04325a3c96f15955b0457a6459b89713ad7))
* payment step with a delivery recap, focus and the amount on the pay button ([44c8d02](https://github.com/konradciok/ceramics-drop/commit/44c8d0223c73173b53972ebe1799e212ec5cce2c))
* payment step with a delivery recap, focus and the amount on the pay button ([cca89c3](https://github.com/konradciok/ceramics-drop/commit/cca89c373031353227fbdb7ca48aab8b279f1af8))
* promote the live drop in the announcement bar and show buyable pieces on the home page ([8f0049a](https://github.com/konradciok/ceramics-drop/commit/8f0049a27b811a7776ff68b883edf60ce0625630))
* promote the live drop in the announcement bar and show buyable pieces on the home page ([fb72d10](https://github.com/konradciok/ceramics-drop/commit/fb72d100fead9c1818f56c08506b616279df6e2b))
* relay paid orders to a Hermes webhook route ([#461](https://github.com/konradciok/ceramics-drop/issues/461)) ([f111563](https://github.com/konradciok/ceramics-drop/commit/f111563d32d20872d489343bc5e4687cc1266ff8))
* Sendcloud carrier adapter and destination registry for shipping from Spain ([6b0c22e](https://github.com/konradciok/ceramics-drop/commit/6b0c22e1af9615e6ce0ab48f5391c8d4e168b5f6))
* Sendcloud carrier adapter and destination registry for shipping from Spain ([c798cb6](https://github.com/konradciok/ceramics-drop/commit/c798cb6b173f07eb66aabe3cbbae6629591292e3))
* ship to eight countries from Spain — copy, JSON-LD and lanes enabled ([4ceb2b1](https://github.com/konradciok/ceramics-drop/commit/4ceb2b1396d87c5d7e0f1e5ce0cf560c0683169b))
* ship to eight countries from Spain — copy, JSON-LD and lanes enabled ([0cdc890](https://github.com/konradciok/ceramics-drop/commit/0cdc890f341eee0c8f2e35f365d99eff89535b33))
* **shop:** family chips filter the shop ([#464](https://github.com/konradciok/ceramics-drop/issues/464)) ([c342248](https://github.com/konradciok/ceramics-drop/commit/c34224808f986854f37a4f05fb0c79d3b665b7ee))
* state that every ceramic piece is food safe and dishwasher safe ([01dde0d](https://github.com/konradciok/ceramics-drop/commit/01dde0db8f2a201a6d1e2c71339e20f0fe44bc0c))
* state that every ceramic piece is food safe and dishwasher safe ([25be63a](https://github.com/konradciok/ceramics-drop/commit/25be63ae0cf6e1a9c480cdb0c0c535e34e9f133c))
* sticky add-to-cart on mobile PDPs and a readable selection bar ([3541120](https://github.com/konradciok/ceramics-drop/commit/35411204186ae58e96210f1d2d68300a61767b25))
* sticky add-to-cart on mobile PDPs and a readable selection bar ([5d6fbab](https://github.com/konradciok/ceramics-drop/commit/5d6fbab5a37d5522837c73911cd52c3c4bf2f1f1))


### Bug Fixes

* add CSRF gate and anti-framing headers to the admin surface ([10174a3](https://github.com/konradciok/ceramics-drop/commit/10174a399cab004c16d39f6ed58487f18a76d424))
* add CSRF gate and anti-framing headers to the admin surface ([adb48ac](https://github.com/konradciok/ceramics-drop/commit/adb48ac956be41253e5bac4a2fdb72e220dde24a))
* answer an empty feed, not 503, when a readable catalogue has nothing public ([486e13b](https://github.com/konradciok/ceramics-drop/commit/486e13bc1dfc6cb77f3b7b342ccb70569fb1f8a4))
* cap ceramic pieces per order and batch validateCart reads ([787621e](https://github.com/konradciok/ceramics-drop/commit/787621e4339ab457ba080b36bc79ffb93ace7a7e))
* cap ceramic pieces per order and batch validateCart reads ([0118859](https://github.com/konradciok/ceramics-drop/commit/0118859f2d4174435645f79c1805ed5be9de01a2))
* cart polish — no iOS zoom on code fields, bigger opt-in, uncropped thumbs ([cf637a9](https://github.com/konradciok/ceramics-drop/commit/cf637a92e39d9a4ddf1c55b6f724d15c2ed1f708))
* cart polish — no iOS zoom on code fields, bigger opt-in, uncropped thumbs ([3e8ddd6](https://github.com/konradciok/ceramics-drop/commit/3e8ddd6c877a8e9d020e26344036c487a08d0078))
* **catalog:** make the medium/large vase and large/wavy bowl families public again ([2b677ef](https://github.com/konradciok/ceramics-drop/commit/2b677ef40ba8b0aec70ec6117634f8a40b190c67))
* **catalog:** make the medium/large vase and large/wavy bowl families public again ([d47b8cf](https://github.com/konradciok/ceramics-drop/commit/d47b8cf1fa229448e5f5cc34af5d25955122c041))
* **catalog:** mark the unsold medium/large vases and large/wavy bowls as sold ([5e7b65a](https://github.com/konradciok/ceramics-drop/commit/5e7b65ae87eea3d77f5ae2230617edc85f2d325f))
* **catalog:** mark the unsold medium/large vases and large/wavy bowls as sold ([a51445e](https://github.com/konradciok/ceramics-drop/commit/a51445e27ea6c40ab7dd54edf9381df5734493c5))
* check point availability and recognise the SDK's idempotency error ([a994cdd](https://github.com/konradciok/ceramics-drop/commit/a994cdde2f469e0bcb684f74ee9f749e436d500b))
* clear the validation field list on pushes that carry none ([5e60d0b](https://github.com/konradciok/ceramics-drop/commit/5e60d0b20e70ec7f9cf5101e7c5a3d2c5b4670dd))
* close the gaps found verifying the conversion-audit tasks ([1ceb6e8](https://github.com/konradciok/ceramics-drop/commit/1ceb6e86528ee4e56012f55d03fd02ba75c6fd16))
* close the gaps found verifying the conversion-audit tasks ([fbc1ae2](https://github.com/konradciok/ceramics-drop/commit/fbc1ae2cf142a819eab969cbce39fcfab16ef7cb))
* drop Brave iOS injected-script errors from Sentry ([cad7747](https://github.com/konradciok/ceramics-drop/commit/cad77471df5225cc878c17064d165cf09f6b1b6b))
* drop Brave iOS injected-script errors from Sentry ([5560a90](https://github.com/konradciok/ceramics-drop/commit/5560a909e14e72cde588f40e4bb830380a2a1a6b))
* drop every print-shop pointer and fix copy that contradicts the storefront ([1331355](https://github.com/konradciok/ceramics-drop/commit/1331355042014ed0bcb985643a9ec17b34d0f187))
* drop every print-shop pointer and fix copy that contradicts the storefront ([d091f11](https://github.com/konradciok/ceramics-drop/commit/d091f113843edd85bfef5594e2c6dd2b04445d1a))
* fence Sendcloud updates to the current shipment and harden the webhook ([8c019d5](https://github.com/konradciok/ceramics-drop/commit/8c019d502a044eb43505fc178fcfcab756f850b2))
* format the Polish postcode and show a lone delivery method as a fact ([7a2996b](https://github.com/konradciok/ceramics-drop/commit/7a2996bfd5ab874f19b2ebb0bf915af35ef8026b))
* format the Polish postcode and show a lone delivery method as a fact ([1110747](https://github.com/konradciok/ceramics-drop/commit/1110747d143f8ab41be0dea5612a60f3b32a013d))
* forward checkout_validation_error fields to GA4 ([2ae9913](https://github.com/konradciok/ceramics-drop/commit/2ae991324859a8a3dff7c6cfb0b91d643f78318d))
* GA4 session stitching, email UTMs and the v20 params in the dataLayer reset ([4eafd63](https://github.com/konradciok/ceramics-drop/commit/4eafd631ee244eb47c955d49b60d67d672fabe19))
* GA4 session stitching, email UTMs and the v20 params in the dataLayer reset ([fd9a5be](https://github.com/konradciok/ceramics-drop/commit/fd9a5be8fc62983d9bb8d92067c547fec57c03b8))
* harden Meta Pixel payloads and CAPI match data ([549da05](https://github.com/konradciok/ceramics-drop/commit/549da05a69f626b2176a867a3af9c09e7c5b8426))
* harden Meta Pixel payloads and CAPI match data ([3c0148a](https://github.com/konradciok/ceramics-drop/commit/3c0148a2819dc7ec5f146b76e208f3ee800d985f))
* harden the payment-step edit against mid-edit payments and failed sends ([0b03580](https://github.com/konradciok/ceramics-drop/commit/0b03580c01f64a1bf85d761ca4b356ab552b9df6))
* harden the payment-step edit against mid-edit payments and failed sends ([874bf7d](https://github.com/konradciok/ceramics-drop/commit/874bf7d143e9570aaa0d3dd0d6bcd41e4062759c))
* harden the Stripe and InPost webhooks ([109d762](https://github.com/konradciok/ceramics-drop/commit/109d762dc636af3649886e8eda28b26d74fd5399))
* harden the Stripe and InPost webhooks (secret guard, token compare, status ordering) ([8823c04](https://github.com/konradciok/ceramics-drop/commit/8823c04e7993327e680857ef6c3f0f8b81a9505d))
* hidden bars leave the tab order; buy bar retires past the inline button ([9ad229c](https://github.com/konradciok/ceramics-drop/commit/9ad229c5cbf12825536a0ea6aede532538ab478f))
* keep an explicit locale choice over Accept-Language ([f08fe65](https://github.com/konradciok/ceramics-drop/commit/f08fe65181b0294b43dfa94167135f95a5936e6a))
* keep an explicit locale choice over Accept-Language ([d0a3193](https://github.com/konradciok/ceramics-drop/commit/d0a3193a6f980c01b8df7d3aceaec4e3344b6d9b))
* keep the cart alive when the delivery country changes ([45717a2](https://github.com/konradciok/ceramics-drop/commit/45717a2a0980c65625418d893f986c96de8b8a76))
* keep the cart alive when the delivery country changes ([73a2c3f](https://github.com/konradciok/ceramics-drop/commit/73a2c3f6c636acd69a372cec411c173ac8645f3b))
* keep the Sendcloud overlay tracked until the SDK removes it ([6c247e6](https://github.com/konradciok/ceramics-drop/commit/6c247e6a402f3b99918f229592a3e5715105fece))
* keep the tunnel size constant out of the route module ([c59383d](https://github.com/konradciok/ceramics-drop/commit/c59383d2cdb7534b0cc83fef7d7d9e304e2b63cd))
* legible mobile tiles and a consent banner that keeps the hero CTA visible ([b641c76](https://github.com/konradciok/ceramics-drop/commit/b641c7668a32abd270457864ecd6885364a70733))
* legible mobile tiles and a consent banner that keeps the hero CTA visible ([6177097](https://github.com/konradciok/ceramics-drop/commit/617709779bdc42d7d0bdac6e724b9377580dfb51))
* let dependabot open weekly npm update PRs ([5c67aff](https://github.com/konradciok/ceramics-drop/commit/5c67aff6cc6a2465942b3f168e0cbcea8a80e38b))
* measure the hero lift against the fold and apply it as a transform ([8e4524d](https://github.com/konradciok/ceramics-drop/commit/8e4524dc4c40bdb0f7732810d0ef575e186c94b1))
* move the Make invoice hook into migrations and authenticate it ([100ff9f](https://github.com/konradciok/ceramics-drop/commit/100ff9ff556db6935e2c7b82da38ea0f6ec712db))
* move the Make invoice hook into migrations and authenticate it ([a91b149](https://github.com/konradciok/ceramics-drop/commit/a91b1495edadab7c18a38fd5fb859b0b48494adf))
* name analytics and ad tools in the privacy policy ([#465](https://github.com/konradciok/ceramics-drop/issues/465)) ([f15f739](https://github.com/konradciok/ceramics-drop/commit/f15f739230bc05b004fa6ed4767f465953daadb9))
* never free a checkout hold that a same-attempt twin still owns ([#468](https://github.com/konradciok/ceramics-drop/issues/468)) ([32208de](https://github.com/konradciok/ceramics-drop/commit/32208de6dcf77dbe448c1d0425e0fcaf326ca80b))
* never sell a held piece outside the paid order; no edit under a landing payment ([4665e03](https://github.com/konradciok/ceramics-drop/commit/4665e033669b3fc216b21c2ff3b70735edde9dc7))
* only badged pieces fill the PDP sibling strip; tick T3 in the plan ([a4fad2f](https://github.com/konradciok/ceramics-drop/commit/a4fad2fa196400e685382ec58bb917f9201a3eed))
* pay label and recap reflect what checkout actually sent and charged ([bdf2ebf](https://github.com/konradciok/ceramics-drop/commit/bdf2ebf8a312da946c630f8d68bd9d49dc09dac4))
* PDP estimate follows the cart's saved country; copy pinned to the lanes ([1273131](https://github.com/konradciok/ceramics-drop/commit/1273131cae61e50d270597a759deaa2e283d5c33))
* recap the delivery the accepted request sent; lock it while in flight ([29e5592](https://github.com/konradciok/ceramics-drop/commit/29e5592ddf9dcfb919246440cbf3896c02a1a04e))
* recognise the claimed and other ShipX statuses ([4be1ca7](https://github.com/konradciok/ceramics-drop/commit/4be1ca77893e42371e0eabeb86f5b7ed482a1766))
* recommend purchasable pieces under "more from this collection" ([160ec92](https://github.com/konradciok/ceramics-drop/commit/160ec920a8a6cfea403bf876dc227a7543609d1e))
* recommend purchasable pieces under "more from this collection" ([575b600](https://github.com/konradciok/ceramics-drop/commit/575b6008768994e9b4fdb0cb8920551edb8b21e1))
* recompute the pay bar when the layout moves the pay button ([463a875](https://github.com/konradciok/ceramics-drop/commit/463a87561cbcbf92ef0005b2f422110d6a5d6f03))
* refresh a replayed order's delivery instead of keying the PI on it ([fa7e96d](https://github.com/konradciok/ceramics-drop/commit/fa7e96d114f620c3bc42fc463f74ea667db3d368))
* refuse sub-floor and fractional ceramic prices in CMS and admin ([63a3dbe](https://github.com/konradciok/ceramics-drop/commit/63a3dbe03c99f1e69edd7558111ac142f74038dc))
* refuse sub-floor and fractional ceramic prices in CMS and admin ([38acff3](https://github.com/konradciok/ceramics-drop/commit/38acff31064b904e107f86f6c6f26b2b1b6b331c))
* reject dot-segment protocol-relative paths in sanitizeNextPath ([753b2c3](https://github.com/konradciok/ceramics-drop/commit/753b2c3c2a18f227a782e92c3628c3009f8f4071))
* reject dot-segment protocol-relative paths in sanitizeNextPath ([bbe5007](https://github.com/konradciok/ceramics-drop/commit/bbe5007bb71dbabac607a795fa2b05f58f70de90))
* release re-reserved pieces in markPaid's under-fulfilment branch ([b7f6a8f](https://github.com/konradciok/ceramics-drop/commit/b7f6a8fae92da8d286104616a2195f5ee1ac18fe))
* remove Stripe invoicing (invoices issued externally) ([0a33398](https://github.com/konradciok/ceramics-drop/commit/0a3339883d0ab932ca56c8a8f6fb827afcc489b7))
* remove Stripe invoicing (invoices issued externally) ([aae5110](https://github.com/konradciok/ceramics-drop/commit/aae511090a95ca216388d638205ce3e5a40a03a0))
* replace Sentry tunnelRoute with a DSN-allowlisted tunnel route ([c42bebe](https://github.com/konradciok/ceramics-drop/commit/c42bebe25e18c91b8bf01e7bf101ddd51a1b289a))
* replace Sentry tunnelRoute with a DSN-allowlisted tunnel route ([aa042ac](https://github.com/konradciok/ceramics-drop/commit/aa042ac8cec3686757a66e1f652c2dca1fa48260))
* require the replay refresh to update the pending order, keep attemptId on a refused point ([9dbed95](https://github.com/konradciok/ceramics-drop/commit/9dbed95603e75b18d6b68808fd2c8672f737593c))
* send order confirmations as inline HTML, not a capped template variable ([#469](https://github.com/konradciok/ceramics-drop/issues/469)) ([88fa7d6](https://github.com/konradciok/ceramics-drop/commit/88fa7d66c121e61d5c80272cac6f7388c3110497))
* shipping copy for parcels sent from Spain to Polish InPost lockers ([cfb21fa](https://github.com/konradciok/ceramics-drop/commit/cfb21fa06d4bb443f8eb9d975b621017cd6c4b7e))
* shipping copy for parcels sent from Spain to Polish InPost lockers ([73dc9c5](https://github.com/konradciok/ceramics-drop/commit/73dc9c58d8a36c18830f37237b673c45c7934a9f))
* show only buyable pieces under "available now" on /sklep ([6d40665](https://github.com/konradciok/ceramics-drop/commit/6d40665b2a79043455a583be4cc7f8b232ae2372))
* show only buyable pieces under "available now" on /sklep ([22a0f95](https://github.com/konradciok/ceramics-drop/commit/22a0f9528781cbeb37ef29c697234bb7500c732e))
* show the per-parcel note once on phones, summary open or not ([c31afee](https://github.com/konradciok/ceramics-drop/commit/c31afeec1d5ce1a4b23e61fc040ddde58bea6765))
* stop automatic ShipX labels and courier delivery while stock ships from Spain ([6ac6b12](https://github.com/konradciok/ceramics-drop/commit/6ac6b12d63bd3c6f1d313512571a7d8043d59aff))
* stop automatic ShipX labels and courier delivery while stock ships from Spain ([61df6a8](https://github.com/konradciok/ceramics-drop/commit/61df6a85173550ffc083995b39770c985b0c4be0))
* stop GA4 event params leaking into later events ([57c892a](https://github.com/konradciok/ceramics-drop/commit/57c892afbded30e143ed547baab39337b0319b41))
* stop GA4 event params leaking into later events ([420dfa8](https://github.com/konradciok/ceramics-drop/commit/420dfa81f1aebc6688f0f1a6cd0343d58318595c))
* track the pay button by scroll position and reveal it after a bar submit ([d3eba64](https://github.com/konradciok/ceramics-drop/commit/d3eba64daf84aeddc6c5000bd12f0be15b89e902))
* trust the checkout Origin header only when it is the request's own ([bf6f06a](https://github.com/konradciok/ceramics-drop/commit/bf6f06a890158a807d85b2373534900c3f6d0c5e))
* trust the checkout Origin header only when it is the request's own ([1af9430](https://github.com/konradciok/ceramics-drop/commit/1af9430b0cbd3aa918104abb3fd31b4e7f32a196))
* upgrade next, sentry, opennext and zod past published advisories ([b495e69](https://github.com/konradciok/ceramics-drop/commit/b495e69292a97bb0e632743cc60f9616e7a84d4f))
* upgrade next, sentry, opennext and zod past published advisories ([2bc450b](https://github.com/konradciok/ceramics-drop/commit/2bc450b14992f3a301108144db93e2e4871fff71))

## [0.20.0](https://github.com/konradciok/ceramics-drop/compare/v0.19.0...v0.20.0) (2026-11-24)


### Features

* drop-2 content — 144 pieces incl. two new plate families (Drop Świąteczny) ([#385](https://github.com/konradciok/ceramics-drop/issues/385)) ([5d89684](https://github.com/konradciok/ceramics-drop/commit/5d896849d3df58ee3c3649d2c2dbfd00df05e90f))
* list the drop-2 families after the Drop Świąteczny launch ([#387](https://github.com/konradciok/ceramics-drop/issues/387)) ([60ba621](https://github.com/konradciok/ceramics-drop/commit/60ba62177992ec36dd7ea0516f2438fbee4202de))
* marketing email consent at checkout ([3b801dd](https://github.com/konradciok/ceramics-drop/commit/3b801ddd0dc938ad022623d71c341ef86a6881ab))
* marketing email consent at checkout ([29de0da](https://github.com/konradciok/ceramics-drop/commit/29de0da8b70ebaa77b7cba22e9660793a531237b))
* switch off studio pickup at checkout ([#388](https://github.com/konradciok/ceramics-drop/issues/388)) ([afb07d2](https://github.com/konradciok/ceramics-drop/commit/afb07d2d168e2af3167a25c3f59190d6bef12542))


### Bug Fixes

* expire frozen checkout opt-ins by age instead of a count cap ([61e2493](https://github.com/konradciok/ceramics-drop/commit/61e2493af8615f7442c70d9a49c11bacc6112022))
* freeze checkout marketing opt-in per attempt; bound Resend error reads ([0e4aef7](https://github.com/konradciok/ceramics-drop/commit/0e4aef7bc829bd123f6ba9b2b09f0b7b35cfb54b))
* freeze checkout opt-in before any await and read it at send time ([be1df40](https://github.com/konradciok/ceramics-drop/commit/be1df40ab25b7e9dd114268a64d58e2c2dbf331a))
* keep the frozen checkout opt-in per attempt, not just the latest ([99f92ff](https://github.com/konradciok/ceramics-drop/commit/99f92ff40504af1bc80ab568eab282e59cb55430))

## [0.19.0](https://github.com/konradciok/ceramics-drop/compare/v0.18.0...v0.19.0) (2026-11-23)


### Features

* drop lifecycle with an upcoming stage and a shop limited to the active drop ([#384](https://github.com/konradciok/ceramics-drop/issues/384)) ([3227d77](https://github.com/konradciok/ceramics-drop/commit/3227d77c5171ae0137c8c2886b53a3738405f10a))
* move fine-art prints to anna-ciok.com ([3e9dda0](https://github.com/konradciok/ceramics-drop/commit/3e9dda08d1fc6de7eaa749edb1ff6f87e320b7dd))
* move fine-art prints to anna-ciok.com ([22de727](https://github.com/konradciok/ceramics-drop/commit/22de727a4439dad266fa65918215cb5fc0091ce4))


### Bug Fixes

* accept minute-precision --since timestamps in orders-cli ([e6c7bc8](https://github.com/konradciok/ceramics-drop/commit/e6c7bc827e91080204abdc1f04cc1502d94bdf97))
* address review on the ceramics shop move ([302575b](https://github.com/konradciok/ceramics-drop/commit/302575b175c28f2706ff46f77609514a39c6fe28))
* address review on the print schema drop ([1076eb9](https://github.com/konradciok/ceramics-drop/commit/1076eb95be0f84005e0160be14096a8ac002b9bd))
* count only ceramic DB rows when deciding the admin catalogue is complete ([f61615b](https://github.com/konradciok/ceramics-drop/commit/f61615b6bb94f0ad113af75602c54341f4be7dc9))
* let the /sklep print-shop link wrap on narrow phones ([f5c795e](https://github.com/konradciok/ceramics-drop/commit/f5c795eddd252d85796e33381c503f92235116ea))
* **market:** show El Médano market as every Saturday ([#377](https://github.com/konradciok/ceramics-drop/issues/377)) ([84e3f73](https://github.com/konradciok/ceramics-drop/commit/84e3f73f5f9aebd3db4386a317c649c7d79bbf98))

## [0.18.0](https://github.com/konradciok/ceramics-drop/compare/v0.17.0...v0.18.0) (2026-11-09)


### Features

* **analytics:** capture Google Ads click ids at checkout; sync analytics docs ([#376](https://github.com/konradciok/ceramics-drop/issues/376)) ([02b6324](https://github.com/konradciok/ceramics-drop/commit/02b63240e509ab48fc5be49cf28afd2446bf762d))


### Bug Fixes

* point bq:query at the live GA4 export dataset and document US bot WAF rule ([#373](https://github.com/konradciok/ceramics-drop/issues/373)) ([3ec1b4c](https://github.com/konradciok/ceramics-drop/commit/3ec1b4ced12d0ad2ce79e08570931072a5fe3bc0))

## [0.17.0](https://github.com/konradciok/ceramics-drop/compare/v0.16.0...v0.17.0) (2026-11-04)


### Features

* **feed:** market param for Meta product feed ([#368](https://github.com/konradciok/ceramics-drop/issues/368)) ([dca2898](https://github.com/konradciok/ceramics-drop/commit/dca2898535cb515604839fdff7c373a324181ba3))
* **layout:** NOVEMBER promo in announcement bar (4 locales) ([#370](https://github.com/konradciok/ceramics-drop/issues/370)) ([61f2b17](https://github.com/konradciok/ceramics-drop/commit/61f2b17e6dc84ffea8dd98d12c59032c24a9633b))


### Bug Fixes

* **invoice:** treat missing order as no-op instead of throwing ([#372](https://github.com/konradciok/ceramics-drop/issues/372)) ([27cf2b6](https://github.com/konradciok/ceramics-drop/commit/27cf2b6b697e10c574f3eddf4cb2963bbe901e1c))

## [0.16.0](https://github.com/konradciok/ceramics-drop/compare/v0.15.0...v0.16.0) (2026-11-03)


### Features

* activate verified September print collection ([b9bb27b](https://github.com/konradciok/ceramics-drop/commit/b9bb27bc0b1bf133bca6c6418b90214de015ef36))
* activate verified September print collection ([27113ad](https://github.com/konradciok/ceramics-drop/commit/27113ad7dfa8eff672f3b55f3799fc2daf2c23fc))
* add /refund-policy page in all 4 locales ([#327](https://github.com/konradciok/ceramics-drop/issues/327)) ([99aa70e](https://github.com/konradciok/ceramics-drop/commit/99aa70e67aac69499ae56fa039cd1030631ed648))
* add Cirrus 05 fine art print ([8bc0434](https://github.com/konradciok/ceramics-drop/commit/8bc0434556ebb42771f6647b5bcafe9700508dea))
* add Cirrus 05 fine art print ([5fd31eb](https://github.com/konradciok/ceramics-drop/commit/5fd31eb040cb0120f6d1a09b4fa71294836d997e))
* add El Médano market landing page ([#349](https://github.com/konradciok/ceramics-drop/issues/349)) ([1ee81ea](https://github.com/konradciok/ceramics-drop/commit/1ee81eaa6cfd1e6362dd0bed4291a1f973569b08))
* apply new fine art print collection layout ([3a48126](https://github.com/konradciok/ceramics-drop/commit/3a48126e117a2513592f6837d572d81cf83f380b))
* apply new fine art print collection layout ([e6a4c0d](https://github.com/konradciok/ceramics-drop/commit/e6a4c0df04581fea63e5aeaceb10d559480163a5))
* **collections:** approved descriptions, header layout and import script ([6f19a53](https://github.com/konradciok/ceramics-drop/commit/6f19a5354fd30e742c5958b1b08eeaaac42c23a1))
* **collections:** copy update after the regrouping and quoted kept text in the import plan ([c241342](https://github.com/konradciok/ceramics-drop/commit/c2413428ad78911a5c93930e771e5edf787fc744))
* **collections:** lead + body layout and sentence-safe meta description ([4e19de9](https://github.com/konradciok/ceramics-drop/commit/4e19de998e111f4dddfccf239e6a97d0966ff72e))
* **collections:** quote the text the description import keeps ([3e16f5b](https://github.com/konradciok/ceramics-drop/commit/3e16f5be8f7d928e77fc501e08aff28bae4625cb))
* **collections:** script to import the approved collection descriptions ([7ad4a9c](https://github.com/konradciok/ceramics-drop/commit/7ad4a9ce5a4c3741c8e475db7971cb04bf506bbd))
* El Médano get-directions as a dedicated conversion event ([#352](https://github.com/konradciok/ceramics-drop/issues/352)) ([feb1353](https://github.com/konradciok/ceramics-drop/commit/feb13539a3c3c7517d481545047b658e0f6d7cf9))
* **feed:** retarget the en merchant feed and print PDP schema to GB/GBP ([#325](https://github.com/konradciok/ceramics-drop/issues/325)) ([a5d1803](https://github.com/konradciok/ceramics-drop/commit/a5d180326a4b61fe5d7f038e8c4a7251e035a5a2))
* gmc:fetch script and shipping-rates runbook ([#365](https://github.com/konradciok/ceramics-drop/issues/365)) ([2c74daf](https://github.com/konradciok/ceramics-drop/commit/2c74daf2b700f4c819699d041ab6e2a674b84743))
* point El Médano directions at the studio's Google Maps link ([#351](https://github.com/konradciok/ceramics-drop/issues/351)) ([a134058](https://github.com/konradciok/ceramics-drop/commit/a1340584d5f9e852b828ee01eb2f078bdd6cb2f6))
* prepare 16 new prints with galleries and localized content ([7745da1](https://github.com/konradciok/ceramics-drop/commit/7745da157fa316719090c5598fc02656e06be9e0))
* prepare new print galleries and localized catalogue content ([932bdce](https://github.com/konradciok/ceramics-drop/commit/932bdce480a6899e334243974f01339050171c1a))
* **prints:** reconcile fine-art-print collection membership with new curation ([70f8efc](https://github.com/konradciok/ceramics-drop/commit/70f8efcc6f561682fd221a62ef5d3d991371af3a))
* **prints:** reconcile print collections with new curation ([f66dd81](https://github.com/konradciok/ceramics-drop/commit/f66dd81828cb87caabab5d720b296c1500e9a3e0))
* split the print shop (/sklep) from a new collection hub (/kolekcje) ([e0c08ac](https://github.com/konradciok/ceramics-drop/commit/e0c08ac0b2a06a1a997629ecb09427449297acbe))
* split the print shop (/sklep) from a new collection hub (/kolekcje) ([0ad2fd9](https://github.com/konradciok/ceramics-drop/commit/0ad2fd9fb2848a31c357ec2de2c4788bf3970a48))
* support new print batches and draft asset preparation ([5d17b22](https://github.com/konradciok/ceramics-drop/commit/5d17b22343c1b2a478aa6305f85e0a473f344d7e))
* translate El Médano market page (PL/ES/DE + FR/NL/NO/SV/CS/SK) ([#350](https://github.com/konradciok/ceramics-drop/issues/350)) ([6c6fc7a](https://github.com/konradciok/ceramics-drop/commit/6c6fc7aefd66d5b33a6f4987f72f9550b7c4ecd0))
* workshops.anna-ciok.studio — schema, webhook isolation, shop link ([56f926e](https://github.com/konradciok/ceramics-drop/commit/56f926ed99263756482ce50a7fee6142e2eb42de))
* workshops.anna-ciok.studio — schema, webhook isolation, shop link ([ab92db5](https://github.com/konradciok/ceramics-drop/commit/ab92db51f6283e6b329368cd52838f924649b268))


### Bug Fixes

* add shop colour data for fap058 and list the step in the new-print checklists ([b1e63a6](https://github.com/konradciok/ceramics-drop/commit/b1e63a6cd06be9a0ac9de0771ac48a21ee82bd40))
* **ci:** pin the Playwright e2e job to ubuntu-24.04 ([#361](https://github.com/konradciok/ceramics-drop/issues/361)) ([0af6f66](https://github.com/konradciok/ceramics-drop/commit/0af6f66f3c7edb3e61cff5ed4a907865de5fc1b1))
* **ci:** pin the Supabase CLI to 2.122.1 in the pgTAP job ([#362](https://github.com/konradciok/ceramics-drop/issues/362)) ([6ddae27](https://github.com/konradciok/ceramics-drop/commit/6ddae27fdceaf842a3db2783364739a42ac7432f))
* **cms-api:** return 500 instead of 200 null when post-write read-back fails ([55f015a](https://github.com/konradciok/ceramics-drop/commit/55f015ab440b0151ef7bec27811249fb327e2ad2))
* **cms-api:** return 500 instead of 200 null when post-write read-back fails ([3cdead2](https://github.com/konradciok/ceramics-drop/commit/3cdead2a86c7c52e591fe968795862408bb67e94)), closes [#314](https://github.com/konradciok/ceramics-drop/issues/314)
* **collections:** keep the lead/body split for descriptions with line breaks ([b8cc9e0](https://github.com/konradciok/ceramics-drop/commit/b8cc9e058d9981696c37cb44a818bb77cf7610f1))
* **collections:** resume interrupted import drafts that kept an editor's text ([808d03f](https://github.com/konradciok/ceramics-drop/commit/808d03f262251ff5903b305a9add0308f098e3e6))
* **copy:** confirm the 2-day fulfilment and 5-day delivery term everywhere ([#345](https://github.com/konradciok/ceramics-drop/issues/345)) ([fd75b5b](https://github.com/konradciok/ceramics-drop/commit/fd75b5b44dcdabf7bb7958aa511c1e6ea68f27af))
* **copy:** refresh /sklep fine-art-prints lead across all locales ([#324](https://github.com/konradciok/ceramics-drop/issues/324)) ([762d2ad](https://github.com/konradciok/ceramics-drop/commit/762d2adbd2259b66c519f2a76ffd456818a274ba))
* deduplicate storefront reads and bound catalogue load time ([e125f6b](https://github.com/konradciok/ceramics-drop/commit/e125f6bdf69cc5fcec8bb9b10da7d1bdcc8619a1))
* deduplicate storefront reads and bound catalogue load time ([42217ed](https://github.com/konradciok/ceramics-drop/commit/42217edef941ee9bc480fe5476adb8ca122be2b2))
* **email:** stop naming the print fulfilment partner in customer confirmation copy ([38a43fd](https://github.com/konradciok/ceramics-drop/commit/38a43fd7493b2cf44f7a53f2b9f0269fc3be425e))
* **email:** stop naming the print fulfilment partner in customer confirmation copy ([a03fbf9](https://github.com/konradciok/ceramics-drop/commit/a03fbf9ced587151ee43f49750ed54b5c0718003))
* every surface that shows a shipping price reads the published table ([#364](https://github.com/konradciok/ceramics-drop/issues/364)) ([1ed535e](https://github.com/konradciok/ceramics-drop/commit/1ed535e853e5e4a0447d3f69b527b7d893010ffb))
* **feed:** emit a real google_product_category for fine-art prints ([39565a8](https://github.com/konradciok/ceramics-drop/commit/39565a8ffb5886dce5c9b1e01ff27e1cae15282c))
* **feed:** emit a real google_product_category for fine-art prints ([9234cd0](https://github.com/konradciok/ceramics-drop/commit/9234cd006d63bce6711ffd2026113140c1a6fa38))
* finalize new print collection rollout ([96da37d](https://github.com/konradciok/ceramics-drop/commit/96da37dc190da0194cdcfe53c5fb3154f9ef840c))
* finalize print collection rollout ([7473328](https://github.com/konradciok/ceramics-drop/commit/74733283e1646175d2447fd1664021185dc284c0))
* **invoices:** preserve print line identity across renames ([#294](https://github.com/konradciok/ceramics-drop/issues/294)) ([dd51261](https://github.com/konradciok/ceramics-drop/commit/dd51261ae141555d7def5c9b91a4b94c6db46cab))
* label workshop disputes/refund failures in studio alerts instead of 'order not found' ([880049b](https://github.com/konradciok/ceramics-drop/commit/880049bdff27bc81f23acce2823f7e6527665465))
* limit collection hreflang to indexable locales and document new entry points ([335a8cb](https://github.com/konradciok/ceramics-drop/commit/335a8cbcf19796576c6635ca5a99f472d2c9cc52))
* make the owner's print price list canonical everywhere ([#360](https://github.com/konradciok/ceramics-drop/issues/360)) ([9eb75dd](https://github.com/konradciok/ceramics-drop/commit/9eb75dd57a515653eeb0ce15e2cd89ad70e6170f))
* move El Médano market to Saturday 17 October ([#354](https://github.com/konradciok/ceramics-drop/issues/354)) ([641cd8f](https://github.com/konradciok/ceramics-drop/commit/641cd8f12cd5fb5117dc737ecbdb928a6098d4b5))
* move El Médano market to Saturday 24 October ([947e2a8](https://github.com/konradciok/ceramics-drop/commit/947e2a8a4e36e1773275a5e25794c4ac5e260d23))
* move El Médano market to Saturday 24 October ([b5ed59f](https://github.com/konradciok/ceramics-drop/commit/b5ed59f334f739c4c49cc66c440c8c1044981c78))
* **prints:** cart shipping price matches the rate checkout actually charges ([#330](https://github.com/konradciok/ceramics-drop/issues/330)) ([33c6432](https://github.com/konradciok/ceramics-drop/commit/33c64324a2fe12ea27a5c0e168cf1db5bebd4cb1))
* renumber workshops migrations after the already-applied 20261102 ones ([674cb42](https://github.com/konradciok/ceramics-drop/commit/674cb4257326f56672e7e91dea881bab55dafc6d))
* scope localized euro feed shipping ([#348](https://github.com/konradciok/ceramics-drop/issues/348)) ([941dca4](https://github.com/konradciok/ceramics-drop/commit/941dca4a964c12f843d1df05f010a82ce5be0eec))
* segment merchant feeds by market ([07115f2](https://github.com/konradciok/ceramics-drop/commit/07115f2d67e398f237fcd6c2f907140330d87fef))
* serialize non-Error catch values in worker cron sweep alerts ([2fa8968](https://github.com/konradciok/ceramics-drop/commit/2fa896808927add9819a871d2960d5a1944139d8))
* survive stalled Supabase connections (retry, 503 on cold catalogue, Sentry bot filters) ([#353](https://github.com/konradciok/ceramics-drop/issues/353)) ([a9f7404](https://github.com/konradciok/ceramics-drop/commit/a9f74049e4a0d06312daead1be12206ab7cde713))
* wrap long collection names on narrow screens ([dc39b13](https://github.com/konradciok/ceramics-drop/commit/dc39b134c538b5daf3e23782bd25b922d8267317))
* wrap print collection labels on narrow screens ([0dcd56d](https://github.com/konradciok/ceramics-drop/commit/0dcd56d1e90cefd5817d63fe89f54aef38f68ff5))

## [0.15.0](https://github.com/konradciok/ceramics-drop/compare/v0.14.0...v0.15.0) (2026-09-21)


### Features

* accept an optional definitions override in printDisplayName and groupPrintDesigns ([ed3d971](https://github.com/konradciok/ceramics-drop/commit/ed3d9711e2a2d364cae9a83b0360d4a33e4ec13f))
* add fine-art collections backfill script ([be6da13](https://github.com/konradciok/ceramics-drop/commit/be6da139c169ccce12a13e9511d64a56826fc734))
* add loader for CMS-managed print collections ([45dd8f4](https://github.com/konradciok/ceramics-drop/commit/45dd8f4afa54390532989ada6bdee2b86b4f2167))
* **admin:** mark pieces sold/available from the inventory screen ([d638aca](https://github.com/konradciok/ceramics-drop/commit/d638aca58c829005724ac0e7b92994358d612643))
* **admin:** mark pieces sold/available from the inventory screen ([1433bcb](https://github.com/konradciok/ceramics-drop/commit/1433bcb44a448ce166708c6bab7d75ff21efda1a))
* **asset-jobs:** add a pure publish-assignment builder for CMS-driven revisions ([35b933b](https://github.com/konradciok/ceramics-drop/commit/35b933bfade01bc22ed8f8323f3c23d3ab968760))
* **asset-jobs:** auto-promote a job's staged assets to ready on finalize ([91b8d98](https://github.com/konradciok/ceramics-drop/commit/91b8d98999ffacc15aeb2e077bbe5d652c3b06b1))
* **asset-jobs:** Cloudflare Container processor for print derivatives (Task 11, Phase 3) ([c070415](https://github.com/konradciok/ceramics-drop/commit/c070415b9e30c2a1e323c14bffeb09490434381e))
* **cart:** localize the cart's unassigned-print fallback name ([abe4144](https://github.com/konradciok/ceramics-drop/commit/abe41447843106ebf307384b254798b64f385fd3))
* **cart:** resolve cart lines server-side via a DB-aware DTO (S2b) ([a3ee7ad](https://github.com/konradciok/ceramics-drop/commit/a3ee7adddf831510c22777ccafa18f47e60d36f5))
* **cart:** resolve cart lines server-side via a DB-aware DTO (S2b) ([0366598](https://github.com/konradciok/ceramics-drop/commit/0366598b5edff6691426e8dbd6c6ee3ab35777e8))
* **catalog:** backfill_catalog() must not clobber a CMS-edited product ([3ad6cf4](https://github.com/konradciok/ceramics-drop/commit/3ad6cf4b0d092a64cd3e80e6e687d1abffb421a1))
* **catalog:** backfill_catalog() must not clobber a CMS-edited product ([7e3a8f5](https://github.com/konradciok/ceramics-drop/commit/7e3a8f51effbcfb58ac61a0c21ac976d5a7310a2))
* **checkout-analytics:** wire print naming to CMS-derived collection definitions ([b47864c](https://github.com/konradciok/ceramics-drop/commit/b47864cf53522bc124614176f3e249cca384c0e1))
* **checkout:** price both shipping tracks from the CMS-published rates ([1060aeb](https://github.com/konradciok/ceramics-drop/commit/1060aebecf034d409ae5c4a68ee14dad2961c4dd))
* **cms-api:** add /v1/content handlers wrapping the legacy content admin ([9b61e80](https://github.com/konradciok/ceramics-drop/commit/9b61e80f8aa09f192606470ef8667cf84a439743))
* **cms-api:** add /v1/pricing handlers over a versioned pricing draft table ([b9ee5cf](https://github.com/konradciok/ceramics-drop/commit/b9ee5cfc741216cdf8e1d736d6a8d36e0e1a36be))
* **cms-api:** add Collections resource type (v1 backend) ([04d9df2](https://github.com/konradciok/ceramics-drop/commit/04d9df26cb31a94daa9c3a111a7daf11a354deae))
* **cms-api:** add collections-create handler ([62d7360](https://github.com/konradciok/ceramics-drop/commit/62d7360df0ccacb8ead608153c6ebe1b7323cff9))
* **cms-api:** add collections-list and collections-get handlers ([64bfa7b](https://github.com/konradciok/ceramics-drop/commit/64bfa7b66ce8461c0e6dc871653683963dd90550))
* **cms-api:** add collections-restore handler (Task 8) ([248ce18](https://github.com/konradciok/ceramics-drop/commit/248ce18db78f805cac2d752c0bdda6c4500dc80b))
* **cms-api:** add collections-save handler ([04d4031](https://github.com/konradciok/ceramics-drop/commit/04d4031c2549073ddce9e9d261d98ee423b1bd3a))
* **cms-api:** add POST /v1/jobs/{id}/publish ([ef67786](https://github.com/konradciok/ceramics-drop/commit/ef677860715ac05765ba6dcab20a2684d5197448))
* **cms-api:** add upload-intent/presign/confirm and read-only asset listing (Task 9, Phase 1) ([8ca7227](https://github.com/konradciok/ceramics-drop/commit/8ca7227aba73aada232808a20cf25c3f565b5dd5))
* **cms-api:** durable print-asset job queue with a stub processor (Task 10, Phase 2) ([de1a073](https://github.com/konradciok/ceramics-drop/commit/de1a073bb8e42562efdeca38cdf9aee92ccfeaaa))
* **cms-api:** private CmsApi entrypoint for cms-ceramics (S1) ([#302](https://github.com/konradciok/ceramics-drop/issues/302)) ([429dd75](https://github.com/konradciok/ceramics-drop/commit/429dd7555f4b911cc065572385c9a9a034b33f15))
* **cms-api:** register the five /v1/shipping-rates handlers (Task 7) ([c170172](https://github.com/konradciok/ceramics-drop/commit/c170172aec84afbbabfd547d7e74b9778e072dfb))
* **cms-api:** require and validate productId on POST /v1/uploads (Task 12) ([efefcfc](https://github.com/konradciok/ceramics-drop/commit/efefcfca5fc9838ab820f3f68c9a7d61edf30863))
* **cms-api:** shipping-rates schema, backfill and pure adapters (Task 7) ([a9ada03](https://github.com/konradciok/ceramics-drop/commit/a9ada035cc999538c13b2588ddfcdc2d4cd62b54))
* **cms-api:** wire collections routes into the CmsApi router (Task 9) ([12310ec](https://github.com/konradciok/ceramics-drop/commit/12310ecaec8e41d3477356e060468426fa75796d))
* **cms:** add collections mapping, validation, and shared Field/Resource types ([d54c9f2](https://github.com/konradciok/ceramics-drop/commit/d54c9f24f83822a4f05271df780a4483e2de3f45))
* **cms:** add collections schema, draft/publish/restore RPCs, pgTAP coverage ([04fc621](https://github.com/konradciok/ceramics-drop/commit/04fc6218d504c4d3c23e2f7fc38286ac229fc773))
* **cms:** add collections-publication handler (Task 7) ([56b8d69](https://github.com/konradciok/ceramics-drop/commit/56b8d6994a1ceedea0664496286b97bde11f02c8))
* **cms:** default a CMS-published ceramic onto the active drop; materialize title/description ([306a56f](https://github.com/konradciok/ceramics-drop/commit/306a56f2e3ad0651c8dcca7eb57377af377609fb))
* **cms:** default a CMS-published ceramic onto the active drop; materialize title/description ([634b9bc](https://github.com/konradciok/ceramics-drop/commit/634b9bce75ed1c9f5569bad002b59e2bf9432fd0))
* **contract:** add POST /v1/collections endpoint and ResourceCreate schema ([91c4eda](https://github.com/konradciok/ceramics-drop/commit/91c4edadddc263075f44a08126255c605d3b530d))
* curate and guard the fine art print catalog ([af0137b](https://github.com/konradciok/ceramics-drop/commit/af0137b39d5d69e82dac2ebde59a35496fd71005))
* curate fine art print collections ([52b0406](https://github.com/konradciok/ceramics-drop/commit/52b0406e7fbdabb1a0fd7c0f25c3c35e273b7e3d))
* derive print numbering from curation map ([7fe99af](https://github.com/konradciok/ceramics-drop/commit/7fe99af5b2ffbdb8f0fa917e4b57526bc04773a6))
* **feed:** restrict Google + Meta merchant feeds to fine-art prints ([968c958](https://github.com/konradciok/ceramics-drop/commit/968c958df92ae2ee657ff5b9a9b231ef66c33425))
* **feed:** restrict Google + Meta merchant feeds to fine-art prints ([0af1f1e](https://github.com/konradciok/ceramics-drop/commit/0af1f1eff875de2aa6de6ec4d7d240ca0d80f863))
* **footer:** PSTR-style layout with mobile accordions, social row, payment badges ([#267](https://github.com/konradciok/ceramics-drop/issues/267)) ([38dd01c](https://github.com/konradciok/ceramics-drop/commit/38dd01ce23807a5baa2af547a8071cc09103bb22))
* **gift-cards:** add balance ledger, checkout payment-mode, and active-drop guard ([#296](https://github.com/konradciok/ceramics-drop/issues/296)) ([d9bbf58](https://github.com/konradciok/ceramics-drop/commit/d9bbf58c3b9e5f49615549116dbda29a477a40eb))
* **home:** hero-beat shows 5 daily-rotated print tiles ([#265](https://github.com/konradciok/ceramics-drop/issues/265)) ([d5e9421](https://github.com/konradciok/ceramics-drop/commit/d5e9421bba6291dfbbd18be91634c79d0d776777))
* **home:** PSTR-style full-bleed CMS-managed homepage hero ([#263](https://github.com/konradciok/ceramics-drop/issues/263)) ([5ebcd84](https://github.com/konradciok/ceramics-drop/commit/5ebcd840bb31565a3dd6963899d58eb788ec860c))
* **home:** redesign homepage as print-first ([#291](https://github.com/konradciok/ceramics-drop/issues/291)) ([29465ca](https://github.com/konradciok/ceramics-drop/commit/29465ca4926ff736015aaadc490652521bb2407f))
* **home:** retell the homepage as one studio, two media ([afe8305](https://github.com/konradciok/ceramics-drop/commit/afe830597fadac0d8fff32132b799444c649c40a))
* **home:** retell the homepage as one studio, two media ([80ed53d](https://github.com/konradciok/ceramics-drop/commit/80ed53dfc6bc96c0828d4357cadc8539e0379348))
* let print analytics events accept a pre-resolved item name ([5fa4f33](https://github.com/konradciok/ceramics-drop/commit/5fa4f33dc59a38ec03cbfcadef6c018a7e7bdef7))
* **pricing:** ceramic EUR/GBP prices become genuinely DB-backed ([acecacf](https://github.com/konradciok/ceramics-drop/commit/acecacf3186428d01640c8ec7834786be08e7590))
* **pricing:** ceramic EUR/GBP prices become genuinely DB-backed ([876f077](https://github.com/konradciok/ceramics-drop/commit/876f0770c16851c949a33dd9af760ea8575f1b18))
* project print curation into catalog ([7fe7b70](https://github.com/konradciok/ceramics-drop/commit/7fe7b707d269782390b00ceb769f4386aa3d10aa))
* promo codes across both checkout tracks ([#270](https://github.com/konradciok/ceramics-drop/issues/270)) ([08c1f46](https://github.com/konradciok/ceramics-drop/commit/08c1f4662ede53c24bdb2f7dc1a54cb0df7fbe23))
* resolve account order-history print names from the CMS ([d4073f2](https://github.com/konradciok/ceramics-drop/commit/d4073f2bbb71892ca46dd7e106503cde18460259))
* resolve admin listing print labels from the CMS ([1240ada](https://github.com/konradciok/ceramics-drop/commit/1240ada37c132e2ed4d6102a29aed92b120c5536))
* resolve cart print names from CMS collections, server-side ([c531120](https://github.com/konradciok/ceramics-drop/commit/c53112011c82c2c9f888f9af5a5876269b103962))
* resolve invoice line-item print names from the CMS ([29134f1](https://github.com/konradciok/ceramics-drop/commit/29134f1beba3838421be9e838938b3bdd9569e21))
* resolve PDP add/remove-to-cart analytics name from the CMS ([2167a99](https://github.com/konradciok/ceramics-drop/commit/2167a99844948519bd9a8dab1b68639074cf3765))
* resolve PDP view analytics name from the CMS ([42b2761](https://github.com/konradciok/ceramics-drop/commit/42b2761936dda0ad6f7c040221c2bec3cf2770aa))
* resolve print collection tile analytics names from the CMS ([a563b78](https://github.com/konradciok/ceramics-drop/commit/a563b7860ff4c4ceee5a2d870c3f8a3849922904))
* resolve product-feed print titles from the CMS ([718dc17](https://github.com/konradciok/ceramics-drop/commit/718dc170d6292d60dc2f1abb18a4781e314640bf))
* resolve purchase-conversion print item names from the CMS ([353d5b7](https://github.com/konradciok/ceramics-drop/commit/353d5b706e1bf403fd9a7124060bbb864aa827c9))
* **shop:** add gift card product, purchase flow, and redemption ([#290](https://github.com/konradciok/ceramics-drop/issues/290)) ([6447559](https://github.com/konradciok/ceramics-drop/commit/644755974276f68f3913a3e797c67f942d52acbd))
* wire /sklep to CMS-managed print collections ([74142a6](https://github.com/konradciok/ceramics-drop/commit/74142a60b2d8e54b773dab883615203189ef4935))
* wire remaining fine-art-print consumers to the CMS (Plan 2) ([8d35727](https://github.com/konradciok/ceramics-drop/commit/8d35727bfbc2a54ebc99afe460b1698c20a2bd79))
* wire SEO structured data to CMS-managed print collections ([7bd12fa](https://github.com/konradciok/ceramics-drop/commit/7bd12fafceb71ff8a6abcf8265ff8ea9f3bef9c3))
* wire the homepage to CMS-managed print collections ([e2bfd60](https://github.com/konradciok/ceramics-drop/commit/e2bfd60dd6358d126de648ac9ed4abeea61b7c57))
* wire the print PDP to CMS-managed print collections ([d57789d](https://github.com/konradciok/ceramics-drop/commit/d57789dbd02ef74326f6df9780c7c2fb02c28eb7))


### Bug Fixes

* address CodeRabbit review feedback ([#268](https://github.com/konradciok/ceramics-drop/issues/268)) ([2816f0b](https://github.com/konradciok/ceramics-drop/commit/2816f0bd78b701b74caa45d87a4f14c822c16875))
* address final whole-branch review findings for collections v1 ([57ba87c](https://github.com/konradciok/ceramics-drop/commit/57ba87c999b1bb6802647330417fc091ccd70caa))
* address PR [#299](https://github.com/konradciok/ceramics-drop/issues/299) review — replay item-count anomaly guard, issues-path diagnostics on lost CAS ([0f3cef4](https://github.com/konradciok/ceramics-drop/commit/0f3cef46d91be72faabe7df0af40f153046946b7))
* address PR [#299](https://github.com/konradciok/ceramics-drop/issues/299) round-2 review — OnHold finalization CAS, remove_from_cart price ([17adb0d](https://github.com/konradciok/ceramics-drop/commit/17adb0dd09cd7df72e824e84ec9efe726f78aa8b))
* address PR [#313](https://github.com/konradciok/ceramics-drop/issues/313) CodeRabbit review feedback ([5f1bde3](https://github.com/konradciok/ceramics-drop/commit/5f1bde348ade6b2056a5051fe9f6b451d3e95622))
* **admin:** let set-piece-status/toggle-showroom accept DB-only product ids ([89cc9c4](https://github.com/konradciok/ceramics-drop/commit/89cc9c4a476b0415c583031ae51adb14f130cbb8))
* **admin:** let set-piece-status/toggle-showroom accept DB-only product ids ([7571049](https://github.com/konradciok/ceramics-drop/commit/75710495007140346aea51c956b6ab110deed729))
* **admin:** reject non-boolean sold in set-piece-status ([77c0496](https://github.com/konradciok/ceramics-drop/commit/77c049614948641a77b016b2d8e98dfe040b938c))
* **admin:** stop hero editor staying dirty after a media save ([#264](https://github.com/konradciok/ceramics-drop/issues/264)) ([3be3600](https://github.com/konradciok/ceramics-drop/commit/3be3600d59c23943ef789c69d17e24644d3b5003))
* **asset-jobs:** add claim lease/fencing and a job-wide render deadline ([0829b5c](https://github.com/konradciok/ceramics-drop/commit/0829b5c078f3d41cb6833ccc51e9ca0974526756))
* **asset-jobs:** alert synchronously on failed_action_required (review finding) ([8a5bc80](https://github.com/konradciok/ceramics-drop/commit/8a5bc80f41c65ff4812d686980c8c3b4b068ae69))
* **asset-jobs:** container name collision, unverified writes, missing render deadline (review) ([57fad20](https://github.com/konradciok/ceramics-drop/commit/57fad2068beca8253e091c27d38341c4db3e96c1))
* **asset-jobs:** correct the stranded-job cutoff's retry-budget math ([db2622f](https://github.com/konradciok/ceramics-drop/commit/db2622f821838c6c88b885aa355eec917ce51b65))
* **cart:** don't let inventory pruning race the cart-lines DTO ([e4e0c76](https://github.com/konradciok/ceramics-drop/commit/e4e0c7634aa44d2a776527042a2f0aa43eceeb65))
* **cart:** resolve DB-only ceramics in cart/selection-bar display ([ee70149](https://github.com/konradciok/ceramics-drop/commit/ee70149acaf8443c428069abba85aeebb1d0e01e))
* **cart:** resolve DB-only ceramics in cart/selection-bar display ([201c64e](https://github.com/konradciok/ceramics-drop/commit/201c64e857b3dc6ee6431f186748761659016bdd))
* **catalog:** bound every Supabase read in the PDP hot path with a timeout ([#272](https://github.com/konradciok/ceramics-drop/issues/272)) ([c5a0370](https://github.com/konradciok/ceramics-drop/commit/c5a03700fdfef13923b8fd60df15af0dde433802))
* **checkout:** never charge gift-card orders the published odbior rate ([8bb8654](https://github.com/konradciok/ceramics-drop/commit/8bb86540885638fc50761a5429d00808b0aae7c0))
* **checkout:** pin the gift-card panel to the charged currency; correct total's doc ([9cbb44c](https://github.com/konradciok/ceramics-drop/commit/9cbb44c97d273641e14490620535c05b691d0874))
* **checkout:** print pricing must not silently charge a stale default on a DB outage ([5ba9457](https://github.com/konradciok/ceramics-drop/commit/5ba9457b7f4d156265c417469143713d79a3491a))
* **checkout:** print pricing must not silently charge a stale default on a DB outage ([04862e3](https://github.com/konradciok/ceramics-drop/commit/04862e3d42dc8e57d9fe5a188a43a22273abf410))
* **checkout:** reject malformed/incoherent amounts instead of showing stale estimate ([f4efd47](https://github.com/konradciok/ceramics-drop/commit/f4efd4713bc0fb81848dbf9d847bbf0d4f1633f3))
* **checkout:** reuse validateCart's resolved print-pricing config for shipping ([240949c](https://github.com/konradciok/ceramics-drop/commit/240949c5c651fca0bea2799a82c11714b8d66b2a))
* **checkout:** show the charged shipping/total once the PaymentIntent exists ([8525328](https://github.com/konradciok/ceramics-drop/commit/8525328031378fc33e1d05ef25c9946ec47ad81f))
* close HIGH/MEDIUM findings from the 2026-09-11 launch audit ([51fbace](https://github.com/konradciok/ceramics-drop/commit/51fbace6e3e92bec253ff744d0ce574f9a77c494))
* close HIGH/MEDIUM findings from the 2026-09-11 launch audit ([356fbae](https://github.com/konradciok/ceramics-drop/commit/356fbaeb0a7561f6e8e4e5131b4ff96246fe17d1))
* close print rollout cache and activation gaps ([87ae714](https://github.com/konradciok/ceramics-drop/commit/87ae714fbd1d26e79f3e8a87167ad962774d1ccd))
* **cms-api,asset-jobs:** whole-branch review findings 2-6 ([1e4fd94](https://github.com/konradciok/ceramics-drop/commit/1e4fd9439bcf1fc219475a867c62adbea47dec8d))
* **cms-api:** make the publish-time rate scale check trailing-zero agnostic ([4555345](https://github.com/konradciok/ceramics-drop/commit/45553459b9e64f03e40452ea4a859eb365cd4db1))
* **cms-api:** never orphan a print_asset_uploads row on presign failure ([472d5a2](https://github.com/konradciok/ceramics-drop/commit/472d5a21dc38c15c70cfa445010ae9c3cd656001))
* **cms-api:** protect the print-collection kind tag on collections ([e297fb0](https://github.com/konradciok/ceramics-drop/commit/e297fb003f7c86a1015f615e1b37185ff467d879))
* **cms-api:** release idempotency key on any thrown error in jobs-publish ([29f75b7](https://github.com/konradciok/ceramics-drop/commit/29f75b7dab699dff9bc457dc5b38ab327f257d74))
* **cms-api:** report environment=integration on the preview Worker ([6cc8484](https://github.com/konradciok/ceramics-drop/commit/6cc84840ffb08f6c099baa7092c155d81ee7d283))
* **cms-api:** report environment=integration on the preview Worker ([ddcaccb](https://github.com/konradciok/ceramics-drop/commit/ddcaccb429e125a302fb127b0df6e62beeb5fdfe))
* **cms-api:** thread ctx.supabase through content.ts so CmsApi's service-binding path works ([5ad737e](https://github.com/konradciok/ceramics-drop/commit/5ad737e602f098066bb7f79e5a641c8f2033685a))
* **cms-api:** treat an empty-string drop_id as absent, not a real override ([dd8b9ea](https://github.com/konradciok/ceramics-drop/commit/dd8b9ea4b935fba267fa8e514e8c1aaebf26c533))
* **cms-api:** treat an empty-string drop_id as absent, not a real override ([a942f1e](https://github.com/konradciok/ceramics-drop/commit/a942f1e20a786eed5ab6c1519ad204e18795d2ef))
* **cms:** bound print-pricing revision lookup with supabaseTimeout ([3c2cd68](https://github.com/konradciok/ceramics-drop/commit/3c2cd684aad43e12eec0ff43ec8923d2c47054b0))
* **cms:** cover product validation by uploads-create's release-on-error boundary ([a0a7335](https://github.com/konradciok/ceramics-drop/commit/a0a7335130b3caf32d3e6b79b039bab073420338))
* **cms:** harden print-collections loader for the whole-branch review ([cdeec88](https://github.com/konradciok/ceramics-drop/commit/cdeec8822f23769ae669170b490675a93825ec0f))
* **cms:** log a warning when a collection has no matching draft row ([389e612](https://github.com/konradciok/ceramics-drop/commit/389e61291b3f6182afc6c12b19b6749d2868f014))
* **cms:** read product notes leniently so a retired design never blanks a category ([#275](https://github.com/konradciok/ceramics-drop/issues/275)) ([a9e6a2e](https://github.com/konradciok/ceramics-drop/commit/a9e6a2ec32ffa7c503fcaf8849d49e6e0df45622))
* **cms:** reject re-confirming an already-confirmed upload with 409 ([164275e](https://github.com/konradciok/ceramics-drop/commit/164275e4dee05f4eec713a848567cf53232286c3))
* **cms:** restore job status when jobs-retry's queue send fails ([fc90310](https://github.com/konradciok/ceramics-drop/commit/fc90310808b404b85ec4c954a729d519e798b41f))
* **cms:** sweep + alert print-asset jobs stranded by a failed queue send ([4f76ef6](https://github.com/konradciok/ceramics-drop/commit/4f76ef6e2206409bcf8db5b586fa021dec575777))
* **cms:** tag print collections and log the backfill target ([a13afe4](https://github.com/konradciok/ceramics-drop/commit/a13afe4dc1651d445767ffa6e162e090531bc35b))
* **cms:** time out the container readiness health check ([fbd4700](https://github.com/konradciok/ceramics-drop/commit/fbd470032a360be6b2273b3a84e73820343aa45c))
* **cms:** use the true latest content version, not a stale demoted draft ([5793f8d](https://github.com/konradciok/ceramics-drop/commit/5793f8db26d550d9287c1ad52f11a8380e62d174))
* **cms:** use the true latest content version, not a stale draft left over from an earlier publish ([6d0c049](https://github.com/konradciok/ceramics-drop/commit/6d0c049822c7cb397b1d5dfa5ddcd93076e221e0))
* **cms:** validate jobs-create assetId as a UUID before querying ([2b545b3](https://github.com/konradciok/ceramics-drop/commit/2b545b3fa901c294f27dc3415bbe18edbb7a83d1))
* **container:** drop root privileges in the print-asset processor image ([408d4a2](https://github.com/konradciok/ceramics-drop/commit/408d4a27d35b02c8ccae754c960e82cf12a6310d))
* **content:** homepage editorial shot — art-directed desktop/mobile photos ([550bae5](https://github.com/konradciok/ceramics-drop/commit/550bae52ab7d4a81bdb04f144f0fa8a55ab13e87))
* **content:** homepage editorial shot — art-directed desktop/mobile photos ([450dd7a](https://github.com/konradciok/ceramics-drop/commit/450dd7a3ed11c4cef407892013e1af190d0d228d))
* **content:** swap studio story photo and print-PDP artist photo ([3c9f584](https://github.com/konradciok/ceramics-drop/commit/3c9f58470aba9fd40598eee8ba3bee1f39723b6d))
* **content:** swap studio story photo and print-PDP artist photo ([d4326be](https://github.com/konradciok/ceramics-drop/commit/d4326beb016b802633a2fe83c026585f910579b2))
* **copy:** close production gaps from PR [#295](https://github.com/konradciok/ceramics-drop/issues/295) copy rewrite ([#297](https://github.com/konradciok/ceramics-drop/issues/297)) ([8fe7988](https://github.com/konradciok/ceramics-drop/commit/8fe79883fe63ee5a46034b2fc54fab666c8376bf))
* **copy:** replace bare design numbers in print descriptions with natural language ([#298](https://github.com/konradciok/ceramics-drop/issues/298)) ([607b14a](https://github.com/konradciok/ceramics-drop/commit/607b14aa941ee0b0f0ddd19362d097f2e1148e44))
* **db:** add products_ceramic_category_valid CHECK constraint ([#303](https://github.com/konradciok/ceramics-drop/issues/303)) ([a333665](https://github.com/konradciok/ceramics-drop/commit/a3336654ed6e5efa5866623241656bb699dd0eb7))
* gate final OpenNext catalog artifacts ([56993f3](https://github.com/konradciok/ceramics-drop/commit/56993f35d0497b30541b4e6a4935a49c45e7bc4e))
* guard print curation rollout ([f1177a7](https://github.com/konradciok/ceramics-drop/commit/f1177a7994f8d083b53dc27281d32eedf0793e05))
* guard the pre-mapping releaseIdempotencyKey call too (CodeRabbit re-review) ([f2feb30](https://github.com/konradciok/ceramics-drop/commit/f2feb3040daf29684d25e53aef2dc6a66f7eda0f))
* **home:** address PR review feedback ([#262](https://github.com/konradciok/ceramics-drop/issues/262)) ([39471ef](https://github.com/konradciok/ceramics-drop/commit/39471ef4ba31ee995b948fdf645072dbc6b074c5))
* **invoice:** key print invoice items by design + SKU, skip lines a draft already holds ([#274](https://github.com/konradciok/ceramics-drop/issues/274)) ([eb949ad](https://github.com/konradciok/ceramics-drop/commit/eb949ad201237bf44e2449cfbab2f7d01217e914))
* **invoice:** skip collection-definitions read on idempotent early return ([6106366](https://github.com/konradciok/ceramics-drop/commit/610636686349d1e5785082438f676ed8fb214973))
* keep catalog reads live and backfills atomic ([947dfcb](https://github.com/konradciok/ceramics-drop/commit/947dfcb60763027b9bb088976bd35f5c0d2ca890))
* **prints:** name prints by collection and sequential number ([#293](https://github.com/konradciok/ceramics-drop/issues/293)) ([593b611](https://github.com/konradciok/ceramics-drop/commit/593b6111c2febf8a787dbd61efc961fcd987590f))
* **prints:** real localized print descriptions + docs status sweep ([196ffa1](https://github.com/konradciok/ceramics-drop/commit/196ffa1e0a8de467f5088b303a89074ccc867a54))
* **prints:** replace placeholder print descriptions with real localized copy ([811482d](https://github.com/konradciok/ceramics-drop/commit/811482db9e5ce5c048b188eef918758b33af33c4))
* **prints:** show print-tile captions below the image ([967e6cd](https://github.com/konradciok/ceramics-drop/commit/967e6cd2f73f45fdd2867d10890e35ff486ad11f))
* **prodigi:** address CodeRabbit review — persisted livemode, CAS park, strict --since, pagination ([fe3300f](https://github.com/konradciok/ceramics-drop/commit/fe3300fdf2fc1d3c9161c81ebf3a8d61b77f6cf5))
* **prodigi:** guard Stripe livemode vs PRODIGI_ENV mismatch ([a05c443](https://github.com/konradciok/ceramics-drop/commit/a05c443b99d11c859356e71afee220965652274e))
* **prodigi:** guard Stripe livemode vs PRODIGI_ENV mismatch, add drift check, close invoice key gap ([7c0343f](https://github.com/konradciok/ceramics-drop/commit/7c0343f638af1d7bf284b4e8d471f289d70a5a08))
* reject template catalog prerenders ([4c219eb](https://github.com/konradciok/ceramics-drop/commit/4c219ebd26f567bfe71027a43e7df364d9ed77be))
* restore deleted tests and add error-path coverage ([37a9c2f](https://github.com/konradciok/ceramics-drop/commit/37a9c2f45cac464ce49b9294da1faf598f09c430))
* revert PL description placeholder — missing_polish requires non-blank pl field ([10b4468](https://github.com/konradciok/ceramics-drop/commit/10b44683ca6e313eed9ca13a7c2363a465b9759a))
* **sentry:** 404 junk locale segments on the homepage, mute in-app browser noise, stop dev reporting ([#276](https://github.com/konradciok/ceramics-drop/issues/276)) ([91d400c](https://github.com/konradciok/ceramics-drop/commit/91d400cb47b3bd7f0991908d1333c153f8f7ccc5))
* **seo:** enforce homepage hero upload budgets server-side (SEO-006) ([#288](https://github.com/konradciok/ceramics-drop/issues/288)) ([2341f0b](https://github.com/konradciok/ceramics-drop/commit/2341f0b29c8077af16c9d2429d605a68f38326e1))
* **seo:** fail-closed catalog visibility on Supabase outage (SEO-003) ([#287](https://github.com/konradciok/ceramics-drop/issues/287)) ([919b405](https://github.com/konradciok/ceramics-drop/commit/919b405b561d5d347646300bf149b4834890bf8e))
* **seo:** give /fine-art-prints, /sklep and /showroom their own OG images ([#279](https://github.com/konradciok/ceramics-drop/issues/279)) ([b5315d1](https://github.com/konradciok/ceramics-drop/commit/b5315d11c959dcadfdd447ecaa03a1e0dafebb9f))
* **seo:** noindex empty ?preview= on product pages (P0-03/SEO-004) ([#283](https://github.com/konradciok/ceramics-drop/issues/283)) ([7eb5b9e](https://github.com/konradciok/ceramics-drop/commit/7eb5b9e0035d6eaf6cd7739d042ec3f9a49f3cc1))
* **seo:** redirect legacy Shopify URLs to their current equivalent ([#280](https://github.com/konradciok/ceramics-drop/issues/280)) ([38b56ef](https://github.com/konradciok/ceramics-drop/commit/38b56effe3afdfe80b99aca5351b26a738a7d18b))
* **seo:** reserve print-tile box to stop fine-art-prints CLS ([#278](https://github.com/konradciok/ceramics-drop/issues/278)) ([436c6c1](https://github.com/konradciok/ceramics-drop/commit/436c6c1982f68d9c9cac6649ecf867a3c8571476))
* **test:** correct import path for prepare-derivatives to resolve inside worktree ([bb4a6aa](https://github.com/konradciok/ceramics-drop/commit/bb4a6aa94d894299ccc110a25b5633ae4bb23822))
* **tests:** deterministic audit-log tie-break in cms_api_collections pgTAP ([98d822b](https://github.com/konradciok/ceramics-drop/commit/98d822b8f4f93d7d1548c0fa3067949c7e78adaa))
* validate exact fine art curation invariants ([f1cb602](https://github.com/konradciok/ceramics-drop/commit/f1cb602115d6da1656f51a52bdf0584ffab81b48))
* **wrangler:** disable local-dev container simulation to unblock CI build ([64269f5](https://github.com/konradciok/ceramics-drop/commit/64269f561ed99e3f33df26bb532a26211867583f))


### Reverts

* **checkout-analytics:** drop Task 2's CMS print-name lookup (no-op in the browser) ([c44e7e5](https://github.com/konradciok/ceramics-drop/commit/c44e7e57b1055f40a96992e0a6047846d71f61d1))

## [0.14.0](https://github.com/konradciok/ceramics-drop/compare/v0.13.0...v0.14.0) (2026-08-20)


### Features

* **admin/products:** list navigation, editor safety, audit timeline ([#234](https://github.com/konradciok/ceramics-drop/issues/234)) ([392bbdf](https://github.com/konradciok/ceramics-drop/commit/392bbdf097c0cb6aae467d3934dd40a6232a4a50))
* **notes:** support fine-art prints in notes:generate ([#230](https://github.com/konradciok/ceramics-drop/issues/230)) ([e2d8acf](https://github.com/konradciok/ceramics-drop/commit/e2d8acfcc1903e83bd5c411c049bd6a9639ed257))
* **print-checkout:** add Google Places address autocomplete ([#257](https://github.com/konradciok/ceramics-drop/issues/257)) ([8a524de](https://github.com/konradciok/ceramics-drop/commit/8a524de3f11ae24ac93327261f36b200eab7e589))
* **prints:** add editorial gallery batch conversion script ([6f34b7b](https://github.com/konradciok/ceramics-drop/commit/6f34b7b3f3369ad153b514f36e7491eea75ba020))
* **prints:** add editorial gallery slides to fine-art-print PDPs ([#258](https://github.com/konradciok/ceramics-drop/issues/258)) ([ea4be84](https://github.com/konradciok/ceramics-drop/commit/ea4be848eb0fc4fa96ddad89f297f2f7e568715d))
* **prints:** admin-managed print PDP sections (accordions, about-artist, expandable note) ([#237](https://github.com/konradciok/ceramics-drop/issues/237)) ([97a17f5](https://github.com/konradciok/ceramics-drop/commit/97a17f54d4775552a2db4f4853928fb6e08413e4))
* **prints:** default listing tiles to the framed-natural mockup ([#236](https://github.com/konradciok/ceramics-drop/issues/236)) ([5fe292c](https://github.com/konradciok/ceramics-drop/commit/5fe292c48a86f9040f94ceb92ecf64c0f642aecd))
* **prints:** generate editorial gallery WebPs for fap001-fap041 ([507b0cd](https://github.com/konradciok/ceramics-drop/commit/507b0cd6e97a15ad1b7e8367253c2ed2ad4e4447))
* **prints:** global admin-managed print price list (EUR-canonical) ([#235](https://github.com/konradciok/ceramics-drop/issues/235)) ([d0f9006](https://github.com/konradciok/ceramics-drop/commit/d0f90062cf884904ae33ef8119a9f20044d7e82c))
* **prints:** real Polish notes for all 43 production designs ([#232](https://github.com/konradciok/ceramics-drop/issues/232)) ([0de2151](https://github.com/konradciok/ceramics-drop/commit/0de21518513530e0f2d10600d168212f58d36fa4))
* **prints:** reset fine-art-print catalog to a fresh 41-painting batch ([ee6d208](https://github.com/konradciok/ceramics-drop/commit/ee6d208d8bdb3590bffb108966e9d6c5e6e46b7e))
* **prints:** reset fine-art-print catalog to a fresh 41-painting batch (code) ([83a6f9a](https://github.com/konradciok/ceramics-drop/commit/83a6f9ad46d31aaf7038b9259ed9864dc7a7ff7b))
* **prints:** show editorial gallery slides on print PDPs ([a8dc027](https://github.com/konradciok/ceramics-drop/commit/a8dc027da4739e1e704e461f181866af144b5ee6))
* **prints:** translate the 43 print notes into en/es/de ([#233](https://github.com/konradciok/ceramics-drop/issues/233)) ([0fd93d8](https://github.com/konradciok/ceramics-drop/commit/0fd93d8471780878c2e7dbadaf2bfc07caa9c165))
* **shop:** add swipe/arrow navigation and a lightbox to the product gallery ([26fb858](https://github.com/konradciok/ceramics-drop/commit/26fb8581cd244f7d53117082be8d19e4e5e69183))
* **shop:** add swipe/arrow navigation and a lightbox to the product gallery ([e64334d](https://github.com/konradciok/ceramics-drop/commit/e64334d381da99572d9e20dbb31cd4118296dc28))


### Bug Fixes

* **admin:** repair print PDP editor layout ([#239](https://github.com/konradciok/ceramics-drop/issues/239)) ([ed3fc7c](https://github.com/konradciok/ceramics-drop/commit/ed3fc7ceddef191125e40da80716683f2ee6a297))
* **db,catalog:** Supabase data-API & schema hardening — Plan 07 (M-2/M-3/M-4/L-10/L-12/L-13) ([#249](https://github.com/konradciok/ceramics-drop/issues/249)) ([a47368a](https://github.com/konradciok/ceramics-drop/commit/a47368a39c2ac57489d977afa55eefa20c235e53))
* **env:** document required checkout/CMS secrets in .env.example + completeness guard (M-17) ([#250](https://github.com/konradciok/ceramics-drop/issues/250)) ([5169f77](https://github.com/konradciok/ceramics-drop/commit/5169f778b7a003a5294d8b15d75f145d6119258b))
* **fulfilment:** print-pipeline rehearsal (Plan 05) — DLQ routing fix, failure-injection override, rehearsal log ([#246](https://github.com/konradciok/ceramics-drop/issues/246)) ([9b3b006](https://github.com/konradciok/ceramics-drop/commit/9b3b0060aa4c6094dd70b725409994ccc66d1d28))
* **fulfilment:** queue-context Supabase client (C-2) + queue logging/backoff + regression guard ([#241](https://github.com/konradciok/ceramics-drop/issues/241)) ([5d9200b](https://github.com/konradciok/ceramics-drop/commit/5d9200b42a7eb419bf4c73ca22e2b8084c50e584))
* **observability:** silence read-only incremental-cache write errors ([#251](https://github.com/konradciok/ceramics-drop/issues/251)) ([500a48d](https://github.com/konradciok/ceramics-drop/commit/500a48db1d7725f28bd2958914ecd30fc501ca6e))
* **prints:** address CodeRabbit nitpicks on the catalog-reset PR ([d05bb8f](https://github.com/konradciok/ceramics-drop/commit/d05bb8fb7c6dc02decaa6380a3b3a919feb09b56))
* **prints:** address final review findings on editorial gallery script ([b96b0b2](https://github.com/konradciok/ceramics-drop/commit/b96b0b291f07891c62def0efeb6742cc9b0f2e95))
* **prints:** temporarily withdraw passe-partout (mount) from sale ([#252](https://github.com/konradciok/ceramics-drop/issues/252)) ([45e20df](https://github.com/konradciok/ceramics-drop/commit/45e20dfbb49d9a6b76ed207630b19f099f4c1e38))
* **prodigi:** Plan 11 — callback shape (F-1), timeouts, outcome branch, reconciliation sweep, URL hygiene ([#247](https://github.com/konradciok/ceramics-drop/issues/247)) ([4827afb](https://github.com/konradciok/ceramics-drop/commit/4827afb51ad4eada17d9a2ddc6b82cf714bce88e))
* **stripe:** refund reconciliation — subscribe-gap fix, refund.failed alert, drift guard + reconcile CLI (C-1/H-3/M-28) ([#245](https://github.com/konradciok/ceramics-drop/issues/245)) ([bd41732](https://github.com/konradciok/ceramics-drop/commit/bd417324cccef6d203b3b58abc4606bbbec0b87e))
* **stripe:** webhook hardening — Plan 06 (H-1, M-5, M-21/22/27, L-4/5/6/7) ([#248](https://github.com/konradciok/ceramics-drop/issues/248)) ([e71d519](https://github.com/konradciok/ceramics-drop/commit/e71d519df75dda3831e83c627f65c4004978c9bc))
* **worker:** cron alerting — paid-on-pending (M-15) + stranded-job watchdog (M-10) ([#244](https://github.com/konradciok/ceramics-drop/issues/244)) ([63439e2](https://github.com/konradciok/ceramics-drop/commit/63439e258db6c240fb1986d18d4a469a14da4cfa))
* **worker:** deliver Sentry alerts from queue/scheduled contexts (M-16) ([#243](https://github.com/konradciok/ceramics-drop/issues/243)) ([8a37f1b](https://github.com/konradciok/ceramics-drop/commit/8a37f1bd584f1b47601994676352b73069633ad2))

## [0.13.0](https://github.com/konradciok/ceramics-drop/compare/v0.12.0...v0.13.0) (2026-08-07)


### Features

* **print-assets:** full-bleed mode for prepare/onboard pipeline (Phases 1-3) ([#219](https://github.com/konradciok/ceramics-drop/issues/219)) ([1460dd7](https://github.com/konradciok/ceramics-drop/commit/1460dd707b5833b2be8ae45a500fd1fb37fef8a7))
* **prints:** fap005 fully live — real gallery + mockup images ([#223](https://github.com/konradciok/ceramics-drop/issues/223)) ([060f2e1](https://github.com/konradciok/ceramics-drop/commit/060f2e129eee481d2ca1b6e6ecab150ffcda64ee))
* **prints:** fap006-fap047 fully live (Phase C batch, 41 designs + fap015 retry) ([#225](https://github.com/konradciok/ceramics-drop/issues/225)) ([4bc0d87](https://github.com/konradciok/ceramics-drop/commit/4bc0d872f38695a7f7f0f8fb11a052284a5fbe76))
* **prints:** group fine-art prints into five curated collections ([#227](https://github.com/konradciok/ceramics-drop/issues/227)) ([96da974](https://github.com/konradciok/ceramics-drop/commit/96da974e89cd9b4078bac4e2dd140dda326f2489))
* **prints:** live print mockups + brown frames ([#205](https://github.com/konradciok/ceramics-drop/issues/205)) ([6167c62](https://github.com/konradciok/ceramics-drop/commit/6167c622d8b900808ce117583baa6e52474694ec))
* **prints:** publish fap005 MVP content, set num for all 43 full-bleed designs ([#220](https://github.com/konradciok/ceramics-drop/issues/220)) ([fcca606](https://github.com/konradciok/ceramics-drop/commit/fcca6062bc33960c3382adcc694f53fd632c9d8f))
* **prints:** publish fap006-fap047 (Phase C batch, 42 designs) ([#224](https://github.com/konradciok/ceramics-drop/issues/224)) ([ac3c3c4](https://github.com/konradciok/ceramics-drop/commit/ac3c3c41aa3b0ae252362883ac3712533a55329a))
* **prints:** withdraw legacy posters fap01-03 — production designs only ([#228](https://github.com/konradciok/ceramics-drop/issues/228)) ([29ed36b](https://github.com/konradciok/ceramics-drop/commit/29ed36b8840639195c309ed87513acdb6ac75726))


### Bug Fixes

* **analytics:** docs-only — AGENTS.md sync describing the already-shipped webhook idempotency ledger and print feed rows (no runtime change) ([#221](https://github.com/konradciok/ceramics-drop/issues/221)) ([6bda2a4](https://github.com/konradciok/ceramics-drop/commit/6bda2a4573ae9a1ab0b171a0c9a80c1dec1c1a49))
* **print-assets:** Windows spawnSync + R2 upload bugs found running the real fap005 pilot ([#222](https://github.com/konradciok/ceramics-drop/issues/222)) ([f8fbd09](https://github.com/konradciok/ceramics-drop/commit/f8fbd099faf6b70c98dc8f02af52ea2014d2d970))

## [0.12.0](https://github.com/konradciok/ceramics-drop/compare/v0.11.0...v0.12.0) (2026-07-29)


### Features

* **analytics:** native GTM tags replace the Custom-HTML bridges (F-03/F-04) ([#215](https://github.com/konradciok/ceramics-drop/issues/215)) ([caf7bc0](https://github.com/konradciok/ceramics-drop/commit/caf7bc0426662bdf7acd625bb323eefd6f6ffcf7))


### Bug Fixes

* **analytics:** event-correctness plan — item_variant symmetry, begin_checkout dedup, currency labels (Plan 3) ([#212](https://github.com/konradciok/ceramics-drop/issues/212)) ([c4b7757](https://github.com/konradciok/ceramics-drop/commit/c4b7757d6d53d8f239f65dd8d1086fa53e5daaa1))
* **analytics:** fine-art prints analytics parity — feeds + full funnel (N-2) ([#211](https://github.com/konradciok/ceramics-drop/issues/211)) ([3602884](https://github.com/konradciok/ceramics-drop/commit/3602884c6126e0beb749fd2c93887ceb3ad4b131))
* **analytics:** GA4 measurement hygiene — EM ownership, CAPI token header, doc conventions (Plan 4) ([#213](https://github.com/konradciok/ceramics-drop/issues/213)) ([93eb4b6](https://github.com/konradciok/ceramics-drop/commit/93eb4b6d992b83a61b52338b035fd8685ec69040))
* **analytics:** identity, CI guards, Sentry/CSP hardening, webhook ledger (Plan 5) ([#214](https://github.com/konradciok/ceramics-drop/issues/214)) ([ac2e510](https://github.com/konradciok/ceramics-drop/commit/ac2e51087ca82e0cf251f43bd1280668ece9c684))
* **analytics:** stop capability tokens leaking to GA4 via page_location (N-1) ([#208](https://github.com/konradciok/ceramics-drop/issues/208)) ([64a636c](https://github.com/konradciok/ceramics-drop/commit/64a636c5a02303bee49a18a01308e8103fcc450a))

## [0.11.0](https://github.com/konradciok/ceramics-drop/compare/v0.10.0...v0.11.0) (2026-07-28)


### Features

* **analytics:** stamp app_version/app_git_sha on GA4 events ([4afef79](https://github.com/konradciok/ceramics-drop/commit/4afef7996e896b69896c2b7d8d46fc5e66ff3d98))
* **analytics:** stamp app_version/app_git_sha on GA4 events ([1fe1b62](https://github.com/konradciok/ceramics-drop/commit/1fe1b621d0fa816d31859800894ac3095d0ec83b))
* **auth:** update customer accounts runbook and implementation plan with Google sign-in status; configure Supabase for production ([881819d](https://github.com/konradciok/ceramics-drop/commit/881819dc6a647976dfb9be262dbd304e0548f145))
* **gtm:** add ACC - Consent Update trigger to the two base tags ([009f4bf](https://github.com/konradciok/ceramics-drop/commit/009f4bfd042dfab083d87e14b3e5a9f6d89b9ef5))
* **marketing:** fire a GA4 refund event to correct revenue on a full refund ([4ef2d3f](https://github.com/konradciok/ceramics-drop/commit/4ef2d3f84ea61322fc8ff5d2f87f2ff5b9eb6e59))


### Bug Fixes

* **analytics:** re-fire GA4/Meta/Clarity when consent is granted mid-session ([b6ab006](https://github.com/konradciok/ceramics-drop/commit/b6ab00615dcb3c9a21f6adec05a74534c4eafcab))
* **analytics:** redact private-sale and CMS preview tokens from dataLayer URLs ([be09db4](https://github.com/konradciok/ceramics-drop/commit/be09db4550aee40cada022588c0d3144813cae0a))
* **analytics:** send real currency on cart-page remove_from_cart ([#203](https://github.com/konradciok/ceramics-drop/issues/203)) ([f439967](https://github.com/konradciok/ceramics-drop/commit/f43996747288e879c1341a7177eac7f6fc2bd02e))
* **checkout:** stop persisting ad identifiers in orders.marketing when consent is denied ([d0d7b64](https://github.com/konradciok/ceramics-drop/commit/d0d7b64312bcc9cf74f37d9b7594ed3bdf6c03e0))
* **consent:** push consent_update directly, drop the analytics.ts coupling ([2e699f2](https://github.com/konradciok/ceramics-drop/commit/2e699f2ed847cda4d123f744153bbd16302becd1))
* **consent:** push consent_update event so GTM can re-fire blocked tags ([c8344b6](https://github.com/konradciok/ceramics-drop/commit/c8344b6b734aa602ef385e2f726bb4f5aa89dd07))
* **marketing:** bound Meta CAPI and GA4 MP requests with an 8s timeout ([bad7a95](https://github.com/konradciok/ceramics-drop/commit/bad7a9595eb517526870e6734d1012d442825287))
* **marketing:** server-side conversions reliability (F-05, F-06, F-08) ([6b37289](https://github.com/konradciok/ceramics-drop/commit/6b37289356a6d19178d63ad2f93435c8057df31d))
* **privacy:** consent &amp; PII hygiene — redact capability tokens, drop ad ids on denied consent (F-24, F-10) ([04a83f4](https://github.com/konradciok/ceramics-drop/commit/04a83f4899159cf12416a975c7641b11245339c8))
* **test:** complete the pricing mock in checkout route.test.ts ([2a0dbd7](https://github.com/konradciok/ceramics-drop/commit/2a0dbd7e67136eaa00d244fe12e9707a36d156fd))
* **webhook:** alert via Sentry when a succeeded payment lands on a dead order ([7b98a09](https://github.com/konradciok/ceramics-drop/commit/7b98a096e4f311c34e5bd24551b1a7d692860c61))
* **webhook:** alert via Sentry when the conversions order lookup fails ([64cd17a](https://github.com/konradciok/ceramics-drop/commit/64cd17a46b385112bb792ff304aa3fbe6a4af843))
* **webhook:** claim conversions_sent_at so a redelivery can't double-send a purchase conversion ([167256d](https://github.com/konradciok/ceramics-drop/commit/167256d353c5ae62757dea1b8ca67c4f7ee29ed2))
* **webhook:** payment_intent.payment_failed no longer releases the reservation hold ([603370c](https://github.com/konradciok/ceramics-drop/commit/603370cef03ee98e378edc7b89a972c4c4749938))


### Performance Improvements

* **webhook:** defer the conversion sends to ctx.waitUntil ([5d9bd1d](https://github.com/konradciok/ceramics-drop/commit/5d9bd1dffe83d9c029052681aa1c62b080f67904))

## [0.10.0](https://github.com/konradciok/ceramics-drop/compare/v0.9.2...v0.10.0) (2026-07-25)


### Features

* **account:** customer accounts — Google/Apple sign-in, order history, tracking (executes PR [#178](https://github.com/konradciok/ceramics-drop/issues/178) plan) ([35ef0f6](https://github.com/konradciok/ceramics-drop/commit/35ef0f6222eac2d6032cab721121e97e7a512f60))
* **account:** navigation entry, e2e coverage, runbook ([52e9f8e](https://github.com/konradciok/ceramics-drop/commit/52e9f8e5638ba40e78e74e44182a45fe2d7a4183))
* **account:** order history and tracking pages ([212bfc4](https://github.com/konradciok/ceramics-drop/commit/212bfc49da57f5284f41320e5d8f6f454454df15))
* **auth:** supabase auth core behind fail-closed env gate ([e69bcd9](https://github.com/konradciok/ceramics-drop/commit/e69bcd9378382d9e3719bdf27e1dfcf5ee852cc9))
* **db:** link orders to auth users and persist prodigi tracking ([c7936dc](https://github.com/konradciok/ceramics-drop/commit/c7936dccab8ded98e54f3aac1771c6f2f4054c21))
* newsletter signup with Resend double opt-in ([ffd399c](https://github.com/konradciok/ceramics-drop/commit/ffd399c2ce7f6e0a060b6bb88a89e2724d44687f))
* newsletter signup with Resend double opt-in ([bfaa4b0](https://github.com/konradciok/ceramics-drop/commit/bfaa4b0efa52505feaaeffc527f9057b0b61af25))
* **prints:** print composition engine — geometry, config parser, sharp compose-master ([bf82b27](https://github.com/konradciok/ceramics-drop/commit/bf82b27220757b3ba1c4fb54bb4707de4004655e))
* **prints:** sharp compose-master module; integer-px contract in composeLayout ([18c4e16](https://github.com/konradciok/ceramics-drop/commit/18c4e16192b939443b58c53363902edd4c5e54e9))


### Bug Fixes

* **account:** address PR [#186](https://github.com/konradciok/ceramics-drop/issues/186) review — indexable backfill, safe migration casts, variant guards ([ea57ea5](https://github.com/konradciok/ceramics-drop/commit/ea57ea5e66c2d73e0416296738fa30a7ca5bf026))
* **account:** owner review — bounded pre-reservation auth resolve, monotonic tracking, locale-aware sign-out ([4fbcb39](https://github.com/konradciok/ceramics-drop/commit/4fbcb3931a9b2e5217b64d22364ae8f456ab5b8d))
* **db:** restrict link_orders_to_user execute to service_role ([8bf1df5](https://github.com/konradciok/ceramics-drop/commit/8bf1df5655fdd6378a45739c85b856c5cc4533cc))
* **e2e:** wait for streamed collection grid in checkout-409 stock probe ([4c0d8f1](https://github.com/konradciok/ceramics-drop/commit/4c0d8f13cb11c6af5edd314941d70cedc5970a24))
* **prints:** address PR [#182](https://github.com/konradciok/ceramics-drop/issues/182) review — signature tracks Y offset, validated config, doc sync ([b934f00](https://github.com/konradciok/ceramics-drop/commit/b934f006b56df148bb880d69f77aab6668dfe07e))
* scope e2e contact fill to checkout root; guard newsletter token decode ([78b4327](https://github.com/konradciok/ceramics-drop/commit/78b432786239324c981bb491eef247bb48ca2d0b))

## [0.9.2](https://github.com/konradciok/ceramics-drop/compare/v0.9.1...v0.9.2) (2026-07-23)


### Bug Fixes

* **checkout:** trim return-page bundle and announce print form errors ([c5bee66](https://github.com/konradciok/ceramics-drop/commit/c5bee66b9d79d9aa4f501ba461b97d15c8d15dcd))
* **print-assets:** enforce strict operator arguments and tracked source ([75dc316](https://github.com/konradciok/ceramics-drop/commit/75dc316ba26678b1e221798f8f04a58843358ec8))
* **print-assets:** rasterise signatures at bounded contain scale ([8d73f27](https://github.com/konradciok/ceramics-drop/commit/8d73f2707e94ded916bc6007fbbe2f385b276fdd))
* **print-assets:** reject bare --env-file with a clean error ([59a6d61](https://github.com/konradciok/ceramics-drop/commit/59a6d6121a0f5463970418377e409770d9a6c78e))
* **print-assets:** validate manifest v2 before external access ([ed9034b](https://github.com/konradciok/ceramics-drop/commit/ed9034b2b13c3a1f41abeb16d6fe2878b55b9dd9))
* **print-assets:** create fulfilment objects with conditional R2 puts ([4a67c57](https://github.com/konradciok/ceramics-drop/commit/4a67c576a01c2a83e64a34a9e0907e515fa12f7a))
* **print-assets:** classify sandbox outcomes and use unique run ids ([6078f03](https://github.com/konradciok/ceramics-drop/commit/6078f0319b49092cec053cb8f6abbff4e5d98428))
* **print-assets:** verify gallery source bytes and null ordering ([6f94981](https://github.com/konradciok/ceramics-drop/commit/6f94981c9a4fde612c3be09fee6cdfa89459e1df))
* **print-assets:** promote verified assets transactionally ([1a10e56](https://github.com/konradciok/ceramics-drop/commit/1a10e56af196a4166df85b51e5d7f52cd3715e8b))
* **print-assets:** redact signed-URL sig values in sandbox issue output ([cf340a6](https://github.com/konradciok/ceramics-drop/commit/cf340a680c3abd7a578826ffcc5884d58b05f847))
* **print-assets:** redact any sig value shape and scope the rollback guarantee ([47943e6](https://github.com/konradciok/ceramics-drop/commit/47943e62a1d0131915be51ceae8afcb304d665a7))

## [0.9.1](https://github.com/konradciok/ceramics-drop/compare/v0.9.0...v0.9.1) (2026-07-18)


### Bug Fixes

* **checkout:** report missing PMC secret to Sentry and cover the fail-closed branch ([c9790f9](https://github.com/konradciok/ceramics-drop/commit/c9790f915df5f80156fdb932b71548b53a97461a))

## [0.9.0](https://github.com/konradciok/ceramics-drop/compare/v0.8.0...v0.9.0) (2026-07-18)


### Features

* **checkout:** collapse the InPost map behind an explicit locker choice ([9f8798f](https://github.com/konradciok/ceramics-drop/commit/9f8798f5c3b05729d2491d044ee09938bb2af636))
* **checkout:** collapse the InPost map behind an explicit locker choice ([5ae1714](https://github.com/konradciok/ceramics-drop/commit/5ae171412e79a3b1a90f5fd6ec454a6ede65f6f3))


### Bug Fixes

* **a11y:** name tile/cart links, open lightbox from keyboard, translate lang label ([5cbd185](https://github.com/konradciok/ceramics-drop/commit/5cbd1850c2449214da341f2df58fa30083b9e246))
* **a11y:** name tile/cart links, open lightbox from keyboard, translate lang label ([f52de51](https://github.com/konradciok/ceramics-drop/commit/f52de51bcd8476cf030859f0b37fd64da88e1e8f))
* **home:** derive card prices/counts from the registry, evergreen delivery notice ([1f51474](https://github.com/konradciok/ceramics-drop/commit/1f51474b30cadb162db8d024ffb7b482019a989c))
* **responsive:** fit status filter on phones, uncrowd 561-860px header, icon-only tile CTA ([7aa9c0c](https://github.com/konradciok/ceramics-drop/commit/7aa9c0c732ba0574d5b910f4d9509170755abb67))
* **responsive:** fit status filter on phones, uncrowd 561-860px header, icon-only tile CTA ([15c49e5](https://github.com/konradciok/ceramics-drop/commit/15c49e59484a7a91050e02a71135fe2aebab907b))
* **storefront:** size button icons and gate cart UI on hydration ([5932d60](https://github.com/konradciok/ceramics-drop/commit/5932d60013089b1ced9ffff37ccbb41a44b38105))

## [0.8.0](https://github.com/konradciok/ceramics-drop/compare/v0.7.1...v0.8.0) (2026-07-18)


### Features

* add print checkout address management ([#157](https://github.com/konradciok/ceramics-drop/issues/157)) ([19f4abb](https://github.com/konradciok/ceramics-drop/commit/19f4abb95ea239275c026ac44fdbe99459f02152))
* **print-assets:** add proportional layout placement math ([2870c9a](https://github.com/konradciok/ceramics-drop/commit/2870c9a396e976f33b7ae2aba72bca8ab09050d4))
* **print-assets:** add proportional print composition ([c63678a](https://github.com/konradciok/ceramics-drop/commit/c63678a5702bbf0bf811b957381f3cd58b0a979e))
* **print-assets:** composition config + additive manifest layout ([aeefaa1](https://github.com/konradciok/ceramics-drop/commit/aeefaa10ebc25ecc8aea3e3a2b27789b3d655d44))
* **print-assets:** rewire prepare CLI to proportional composition ([37237d0](https://github.com/konradciok/ceramics-drop/commit/37237d02814bddb1cf5ee72baae87f54c74f9947))
* **print-assets:** rewrite derivative generation as layer composition ([c98da95](https://github.com/konradciok/ceramics-drop/commit/c98da95264c61353f6d8c79f8aee54c5b519ef50))


### Bug Fixes

* **print-assets:** address review feedback ([ed2ad5d](https://github.com/konradciok/ceramics-drop/commit/ed2ad5d4a349294654fbadf9b37bed0e4d9b9c88))
* **print-assets:** harden proportional composition proof ([e624804](https://github.com/konradciok/ceramics-drop/commit/e62480482b478ddbd03cd3b50db93c7f89393c66))
* **print-assets:** harden status activation RPC ([9b7822a](https://github.com/konradciok/ceramics-drop/commit/9b7822aee31e50d98b486e0debfd428487e715a9))

## [0.7.1](https://github.com/konradciok/ceramics-drop/compare/v0.7.0...v0.7.1) (2026-07-16)


### Bug Fixes

* **env:** correct FULFILMENT_DEBUG_TOKEN spelling in .env.example ([38ff7f5](https://github.com/konradciok/ceramics-drop/commit/38ff7f58481f4387ac0c4040a04d72ecb0ea8ae7))
