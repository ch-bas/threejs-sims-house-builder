/**
 * Share links made by the encoder before the daily result rode in them
 * (#1027), with what they decoded to then. Generated once at v2.0.0 and
 * frozen: decoding them must keep giving exactly these layouts.
 */
export interface ShareLinkFixture {
  readonly hash: string;
  readonly decoded: unknown;
}

export const SHARE_LINK_FIXTURES: Readonly<Record<string, ShareLinkFixture>> = {
  "v1": {
    "hash": "#layout=eyJuYW1lIjoiT2xkIExpbmsgSG91c2Ug4oCUIENow6J0ZWF1IPCfj7AiLCJ3aWR0aCI6OCwiaGVpZ2h0Ijo4LCJmbG9vcnMiOlt7ImlkIjoiZ3JvdW5kIiwibmFtZSI6Ikdyb3VuZCBGbG9vciIsImZsb29yQ29sb3IiOiIjYzlhNTdkIiwiaXRlbXMiOltdfV0sInJvb2YiOnsic3R5bGUiOiJnYWJsZSIsImNvbG9yIjoiIzVkM2EyMyJ9LCJpZCI6ImhvdXNlLXYxIn0",
    "decoded": {
      "name": "Old Link House — Château 🏰",
      "width": 8,
      "height": 8,
      "floors": [
        {
          "id": "ground",
          "name": "Ground Floor",
          "floorColor": "#c9a57d",
          "items": []
        }
      ],
      "roof": {
        "style": "gable",
        "color": "#5d3a23"
      },
      "id": "house-v1"
    }
  },
  "v1SingleStorey": {
    "hash": "#layout=eyJuYW1lIjoiU2luZ2xlIHN0b3JleSIsIndpZHRoIjo2LCJoZWlnaHQiOjUsImZsb29yQ29sb3IiOiIjYWE4ODY2IiwiaXRlbXMiOlt7ImlkIjoiYSIsInR5cGUiOiJjaGFpciIsIm5hbWUiOiJDaGFpciIsIndpZHRoIjoxLCJkZXB0aCI6MSwiaGVpZ2h0IjoxLCJjb2xvciI6IiNmZmZmZmYiLCJpY29uIjoi8J-qkSIsInBvc2l0aW9uIjp7IngiOjEuMjUsInoiOi0wLjV9LCJyb3RhdGlvbiI6MH1dfQ",
    "decoded": {
      "name": "Single storey",
      "width": 6,
      "height": 5,
      "floors": [
        {
          "id": "ground",
          "name": "Ground Floor",
          "items": [
            {
              "id": "a",
              "type": "chair",
              "name": "Chair",
              "width": 1,
              "depth": 1,
              "height": 1,
              "color": "#ffffff",
              "icon": "🪑",
              "position": {
                "x": 1.25,
                "z": -0.5
              },
              "rotation": 0,
              "category": "seating"
            }
          ],
          "floorColor": "#aa8866"
        }
      ]
    }
  },
  "v2TwoStoreys": {
    "hash": "#layout=2.pZCxTsMwFEV_pbqsTpQ4JGk8glQ-ADbUIamdxFJaV7FLKZU_gokFwcRS8V0VI5-AnKZtGBGe3n2-fu8eb7HI5wIMd2s10ka1YqPJaP_ysX_9_Nq9gWAtuanBxgS1kFVturJslGo12P0WkoOhatVqwUGO0246PZo4G3r7tWpUC4aLWZbHqTNLI-aDIVqVuReCwGyWotfnkbcH1cehBFwsXRX42TlaSDA7rim749bM1AIM3--7ZxAslZZGus4Wj2ChT6OY4AnMo5agVSY_3AZ-ZKeW9NlK2WpzDjNx8o94heBDukIM_uuqEz1b6CcnOvofNo92YL-5Qj9OgzRLIpqk2eU4SxI7tVPnUKV7p82mcZGqvGgEBjtjHuU0giUHnFqttPAeKAiKFa-EAaNxEAT2Bw",
    "decoded": {
      "name": "Two storeys, 日本語",
      "width": 8,
      "height": 8,
      "floors": [
        {
          "id": "ground",
          "name": "Ground Floor",
          "floorColor": "#c9a57d",
          "items": [
            {
              "id": "sofa-1",
              "type": "sofa",
              "name": "Sofa",
              "width": 2,
              "depth": 0.9,
              "height": 1,
              "color": "#ffffff",
              "icon": "🪑",
              "position": {
                "x": 1.235,
                "z": -2
              },
              "rotation": 0.3,
              "category": "seating"
            }
          ]
        },
        {
          "id": "first",
          "name": "First Floor",
          "floorColor": "#c9a57d",
          "items": [
            {
              "id": "bed-1",
              "type": "bed",
              "name": "Bed",
              "width": 1.6,
              "depth": 2,
              "height": 1,
              "color": "#ffffff",
              "icon": "🪑",
              "position": {
                "x": -2,
                "z": 2
              },
              "rotation": 1.5707963267948966,
              "category": "bedroom"
            }
          ]
        }
      ],
      "roof": {
        "style": "gable",
        "color": "#5d3a23"
      },
      "id": "house-v2"
    }
  },
  "v2Plain": {
    "hash": "#layout=2.NY1BCsIwFESvUsZt3FiKmq2gbjyBdBGbNAkk_ZKkSAm5u6Ta3Qy8N5MxCa_A8ViaO3kFho-VyYCfGIyy2qQ1jo4oRPBnhpXg0IHmSYJt-m3tzbVi-OMXchTAsRvOojtW2Cbl60hfeoZANIJnxLS4OqHFy9X_YdM62YpDi8J-l4bmqPZvJ-yE8gU",
    "decoded": {
      "name": "My Home",
      "width": 8,
      "height": 8,
      "floors": [
        {
          "id": "ground",
          "name": "Ground Floor",
          "floorColor": "#c9a57d",
          "items": []
        }
      ],
      "roof": {
        "style": "gable",
        "color": "#5d3a23"
      },
      "id": "house-plain"
    }
  }
};

/** The URL origin the v2 fixtures were encoded for. */
export const SHARE_LINK_FIXTURE_ORIGIN = "https://example.com/app";
