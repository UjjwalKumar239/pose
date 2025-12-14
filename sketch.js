let capture;
let poseNet;
let poses = [];

let postureState = "Unknown";
let postureFrames = 0;

let badPostureStart = null;
let slouchTime = 0;

const STABILITY_FRAMES = 15;
const MIN_POSE_SCORE = 0.4;

function setup() {
  createCanvas(800, 500);

  capture = createCapture(VIDEO);
  capture.size(800, 500);
  capture.hide();

  poseNet = ml5.poseNet(capture, () => console.log("PoseNet loaded"));

  poseNet.on("pose", (results) => (poses = results));
}

function draw() {
  // mirror
  translate(width, 0);
  scale(-1, 1);

  image(capture, 0, 0, width, height);

  drawSkeleton();
  drawKeypoints();

  // reset transform
  scale(-1, 1);
  translate(-width, 0);

  drawDashboard();
}

function drawKeypoints() {
  for (let p of poses) {
    if (p.pose.score < MIN_POSE_SCORE) continue;

    for (let kp of p.pose.keypoints) {
      if (kp.score > 0.5) {
        fill(0, 255, 255, 150);
        noStroke();
        ellipse(kp.position.x, kp.position.y, 12, 12);
        fill(255);
        ellipse(kp.position.x, kp.position.y, 5, 5);
      }
    }
  }
}

function drawSkeleton() {
  for (let p of poses) {
    if (p.pose.score < MIN_POSE_SCORE) continue;

    for (let s of p.skeleton) {
      let a = s[0];
      let b = s[1];

      strokeWeight(3);
      stroke(
        a.part.includes("left")
          ? color(255, 0, 150)
          : a.part.includes("right")
          ? color(0, 150, 255)
          : color(255)
      );

      line(a.position.x, a.position.y, b.position.x, b.position.y);
    }
  }
}

function drawDashboard() {
  fill(0, 180);
  rect(10, 10, 340, 170, 10);

  fill(255);
  textSize(14);

  let stablePose = poses.find((p) => p.pose.score > MIN_POSE_SCORE);

  text("People detected: " + (stablePose ? 1 : 0), 20, 35);

  if (!stablePose) {
    text("Posture: Not detected", 20, 60);
    text("Position: Unknown", 20, 80);
    badPostureStart = null;
    slouchTime = 0;
    postureFrames = 0;
    return;
  }

  let data = analyzePosture(stablePose.pose);

  text("Posture Quality: " + postureState, 20, 60);
  text("Body Position: " + data.position, 20, 80);
  text("Posture Score: " + data.score, 20, 100);
  text("Bad posture time: " + slouchTime + "s", 20, 125);
}

function analyzePosture(pose) {
  let nose = pose.nose;
  let ls = pose.leftShoulder;
  let rs = pose.rightShoulder;
  let lh = pose.leftHip;
  let rh = pose.rightHip;

  if (!nose || !ls || !rs || !lh || !rh)
    return { score: 0, position: "Unknown" };

  let shoulderMidY = (ls.y + rs.y) / 2;
  let hipMidY = (lh.y + rh.y) / 2;

  let headToShoulder = abs(nose.y - shoulderMidY);
  let shoulderToHip = abs(shoulderMidY - hipMidY);

  let ratio = shoulderToHip / headToShoulder;

  // ---- Standing vs Sitting ----
  let position = "Unclear";
  if (ratio > 1.6) position = "Standing";
  else if (ratio >= 1.1) position = "Sitting";

  // ---- Posture score ----
  let shoulderDiff = abs(ls.y - rs.y);

  let score = 100;
  if (shoulderDiff > 35) score -= 30;
  if (ratio < 1.3) score -= 40;
  if (nose.y > shoulderMidY) score -= 30;

  score = constrain(score, 0, 100);

  let newState = score > 70 ? "Good" : score > 40 ? "Warning" : "Bad";

  // stability logic
  if (newState === postureState) {
    postureFrames++;
  } else {
    postureFrames = 0;
    postureState = newState;
  }

  // bad posture timer
  if (postureState === "Bad" && postureFrames > STABILITY_FRAMES) {
    if (!badPostureStart) badPostureStart = millis();
    slouchTime = floor((millis() - badPostureStart) / 1000);
  }

  if (postureState !== "Bad") {
    badPostureStart = null;
    slouchTime = 0;
  }

  return { score, position };
}
