# 교차로 보행자와 반려견 모델

모든 모델은 원본 제공 페이지에서 CC0로 공개된 GLB입니다. 원본 얼굴, 머리카락, 피부, 의상 메시와 텍스처를 사용합니다. 웹 전송용 파일은 glTF Transform으로 텍스처를 최대 1024px WebP로 줄이고 메시 및 애니메이션을 meshopt로 압축했습니다. 원본의 인물별 형태와 애니메이션은 유지했습니다.

| 파일 | 원본 모델 |
| --- | --- |
| `daniel.glb` | [Daniel, standing casual](https://www.innerscene.com/tools/library/3d-parts/daniel-3d-person-standing-casual-f788af5a) |
| `priya.glb` | [Priya, athletic walking](https://www.innerscene.com/tools/library/3d-parts/priya-3d-person-woman-athletic-walking-bf61042b) |
| `morgan.glb` | [Morgan, casual with phone](https://www.innerscene.com/tools/library/3d-parts/morgan-3d-person-woman-casual-with-phone-bdd9af61) |
| `nora.glb` | [Nora, older woman walking](https://www.innerscene.com/tools/library/3d-parts/nora-3d-person-older-woman-walking-independently-ddf39f26) |
| `leo.glb` | [Leo, child standing](https://www.innerscene.com/tools/library/3d-parts/leo-3d-person-child-standing-88a69d44) |
| `jordan.glb` | [Jordan, locomotion collection](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-jordan-3d-person-animated-911f1584) |
| `harper.glb` | [Harper, locomotion collection](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-harper-3d-person-animated-797e1e2a) |
| `maya.glb` | [Maya, locomotion collection](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-maya-3d-person-animated-1499b2fd) |
| `sam.glb` | [Sam, locomotion collection](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-sam-3d-person-animated-dc23800f) |
| `theo.glb` | [Theo, teenager with backpack](https://www.innerscene.com/tools/library/3d-parts/theo-3d-person-teenager-standing-with-backpack-a62b7955) |
| `dog.glb` | [Dog, high detail](https://grab3d.com/models/animals/dog/) |
| `owen.glb` | [Owen, delivery courier](https://www.innerscene.com/tools/library/3d-parts/owen-3d-person-delivery-courier-with-parcel-22ad9a9a) |
| `mei.glb` | [Mei, receptionist](https://www.innerscene.com/tools/library/3d-parts/mei-3d-person-receptionist-d36b82b9) |
| `taylor.glb` | [Taylor, worker with clipboard](https://www.innerscene.com/tools/library/3d-parts/taylor-3d-person-worker-with-clipboard-4590fe0f) |
| `riley.glb` | [Riley, standing](https://www.innerscene.com/tools/library/3d-parts/riley-3d-person-woman-standing-8d40398f) |
| `amara.glb` | [Amara, standing office](https://www.innerscene.com/tools/library/3d-parts/amara-3d-person-standing-office-2a16c294) |
| `sage.glb` | [Sage, walking](https://www.innerscene.com/tools/library/3d-parts/sage-3d-person-woman-walking-a458e4c3) |
| `skateboard.glb` | [Skateboard](https://www.innerscene.com/tools/library/3d-parts/skateboard-a7585732) |

`src/intersection/pedestrians.ts`에 07:00, 12:00, 14:00, 18:00, 20:00 기준 인물의 고정 위치와 ID가 있습니다. 현재 모델은 그림자를 드리우거나 받지 않습니다. 개 모델은 원본이 정적 메시이므로 장면에서 보행에 맞춘 다리 변형을 적용합니다.
