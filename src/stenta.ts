export class Stenta {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  public bodyRadius: number; // Base width/radius of body (public for game logic)
  private bodyLength: number; // Total length of body
  private frontRadius: number; // Radius of rounded front
  private tailLength: number; // Length of tail portion (back part that tapers)
  private speed: number; // Movement speed
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0;
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 3000 + Math.random() * 4000; // Change direction every 3-7 seconds (slower)
  private fadeOutTimer: number = 0;
  private isFadingOut: boolean = false;
  private baseSpeed: number;
  public hasBeenScored: boolean = false;
  private currentSpeed: number;
  private pullForceX: number = 0;
  private pullForceY: number = 0;
  private isBeingPulled: boolean = false;
  private fillR: number;
  private fillG: number;
  private fillB: number;
  private borderR: number;
  private borderG: number;
  private borderB: number;
  private previousMovementAngle: number = 0;
  private smoothedMovementAngle: number = 0;
  private isTurning: boolean = false;
  private turnThreshold: number = Math.PI / 60; // ~3 degrees - slower turns
  private wavePhase: number = 0;
  private waveSpeed: number;
  private waveAmplitude: number;
  private tailWavePhase: number = 0;
  private tailWaveSpeed: number;
  private morphPhase1: number = 0;
  private morphPhase2: number = 0;
  private morphPhase3: number = 0;
  private morphSpeed1: number;
  private morphSpeed2: number;
  private morphSpeed3: number;
  private morphFrequency1: number;
  private morphFrequency2: number;
  private morphFrequency3: number;
  private turnCurve: number = 0; // Current curve amount for turning (0 = straight)
  private targetTurnCurve: number = 0; // Target curve amount
  private turnDirection: number = 0; // Direction of turn (-1 left, +1 right, 0 straight)
  private swimmingWavePhase: number = 0; // Phase for propagating swimming wave
  private swimmingWaveSpeed: number; // Speed of wave propagation
  private swimmingWaveAmplitude: number = 0; // Amplitude of swimming wave
  private targetSwimmingWaveAmplitude: number = 0; // Target amplitude
  private hairPositions: Map<number, { currentX: number; currentY: number }> = new Map(); // Track smooth positions for each hair
  private isBeingAttacked: boolean = false; // Whether the zoa is connected to the nucleus
  // Shrink rate calculated to shrink completely in ~3 seconds
  // bodyRadius starts at ~37 (mainBlobRadius * 1.47 where mainBlobRadius = 25)
  // So shrinkRate = 37 / 3 ≈ 12.3 per second
  private shrinkRate: number = 12.3; // Rate at which stenta shrinks when attacked (per second)
  private massRemovedThisFrame: number = 0; // Mass removed this frame (for zoa growth calculation)
  private connectionTimer: number = 0; // Timer to persist connection even if hairs move slightly away
  private static readonly CONNECTION_PERSIST_TIME: number = 200; // Persist connection for 200ms even if hairs move away
  public originalBodyRadius: number; // Store original size for reference (public for game logic)
  private originalBodyLength: number; // Store original length
  private nucleusMorphPhase1: number = 0; // Morphing phase for nucleus blob shape
  private nucleusMorphPhase2: number = 0;
  private nucleusMorphPhase3: number = 0;
  private nucleusMorphSpeed1: number; // Speed of nucleus morphing
  private nucleusMorphSpeed2: number;
  private nucleusMorphSpeed3: number;
  private nucleusMorphFrequency1: number; // Frequency of nucleus morphing waves
  private nucleusMorphFrequency2: number;
  private nucleusMorphFrequency3: number;
  private nucleusMorphAmplitude: number = 0.15; // How much the nucleus can morph
  private nucleusNumPoints: number = 12; // Number of points for blob shape
  private targetCreature: { getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean } | null = null; // Target creature to hunt
  private hairExtension: number = 0; // Current hair extension (0 = normal, 1 = fully extended)
  private targetHairExtension: number = 0; // Target hair extension for smooth animation
  private static readonly BASE_HAIR_LENGTH: number = 13; // Base hair length
  private static readonly MAX_HAIR_LENGTH: number = Stenta.BASE_HAIR_LENGTH * 4; // Maximum extended hair length (4x base = 52 units)
  private static readonly DETECTION_DISTANCE: number = Stenta.BASE_HAIR_LENGTH * 7; // Detection distance (7 hair lengths = 91 units, increased from 5)
  private static readonly STRIKE_DISTANCE: number = Stenta.BASE_HAIR_LENGTH * 3; // Strike distance - when to extend hair (3 hair lengths = 39 units)
  private static readonly FIELD_OF_VISION: number = Math.PI / 2; // 90 degrees field of vision (45 degrees each side)
  private targetRadius: number; // Target radius for smooth growth animation
  private consumingCreature: any | null = null; // Currently consuming creature (worms/germs with shrink method)
  private consumptionShrinkRate: number = 25.0; // Rate at which victim shrinks per second (faster consumption)

  constructor(x: number, y: number, maxWidth: number, maxHeight: number, mainBlobRadius: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Size: ~3x the largest worm size (largest worm is ~49% of blob radius with 3:1 aspect)
    // So stenta body radius is ~1.47 * mainBlobRadius (3x the largest worm radius)
    // Start at 50% of original size
    const sizeRatio = 1.47 * 0.5;
    this.bodyRadius = mainBlobRadius * sizeRatio;
    this.targetRadius = this.bodyRadius; // Initialize target radius
    this.originalBodyRadius = this.bodyRadius;
    
    // Total length including rounded front and pointed tail
    // Much longer and thinner - like a stretched Zoa
    this.bodyLength = this.bodyRadius * 4.5; // Very elongated
    this.originalBodyLength = this.bodyLength;
    
    // Front radius (rounded front like Zoa) - make it more prominent
    this.frontRadius = this.bodyRadius * 0.8; // Rounded front, more like Zoa's circular shape
    
    // Tail length is part of bodyLength - the back portion that tapers to point
    this.tailLength = this.bodyLength * 0.4; // Back 40% tapers to point
    
    // Pinkish color
    this.fillR = parseInt('FF', 16);  // 255 (pinkish)
    this.fillG = parseInt('C0', 16);  // 192 (pinkish)
    this.fillB = parseInt('E0', 16);  // 224 (pinkish)
    
    // Calculate border color (darker version)
    this.borderR = Math.max(0, this.fillR - 40);
    this.borderG = Math.max(0, this.fillG - 40);
    this.borderB = Math.max(0, this.fillB - 40);
    
    // Speed: faster forward movement, but slower turning
    this.baseSpeed = 0.020 + Math.random() * 0.005; // 0.020 to 0.025 (much faster forward movement)
    this.currentSpeed = this.baseSpeed;
    this.speed = this.currentSpeed;
    
    // Wave parameters for body morphing
    this.waveSpeed = 0.0015 + Math.random() * 0.0005; // Slower wave for graceful movement
    this.waveAmplitude = 0.08 + Math.random() * 0.04; // 0.08 to 0.12 radians (subtle wave)
    
    // Tail wave parameters
    this.tailWaveSpeed = 0.002 + Math.random() * 0.001;
    
    // Swimming wave parameters for snake/eel-like motion
    this.swimmingWavePhase = Math.random() * Math.PI * 2;
    this.swimmingWaveSpeed = 0.003 + Math.random() * 0.002; // Wave propagation speed
    
    // Multiple morphing wave phases for continuous edge morphing
    this.morphPhase1 = Math.random() * Math.PI * 2;
    this.morphPhase2 = Math.random() * Math.PI * 2;
    this.morphPhase3 = Math.random() * Math.PI * 2;
    this.morphSpeed1 = 0.002 + Math.random() * 0.001; // Different speeds for complex motion
    this.morphSpeed2 = 0.0015 + Math.random() * 0.001;
    this.morphSpeed3 = 0.003 + Math.random() * 0.0015;
    this.morphFrequency1 = 2 + Math.random() * 2; // Wave frequency along length
    this.morphFrequency2 = 3 + Math.random() * 2;
    this.morphFrequency3 = 1.5 + Math.random() * 1;
    
    // Nucleus morphing parameters (random, independent of movement)
    this.nucleusMorphPhase1 = Math.random() * Math.PI * 2;
    this.nucleusMorphPhase2 = Math.random() * Math.PI * 2;
    this.nucleusMorphPhase3 = Math.random() * Math.PI * 2;
    this.nucleusMorphSpeed1 = 0.0015 + Math.random() * 0.001; // Random speeds for organic motion
    this.nucleusMorphSpeed2 = 0.0012 + Math.random() * 0.0008;
    this.nucleusMorphSpeed3 = 0.002 + Math.random() * 0.001;
    this.nucleusMorphFrequency1 = 2 + Math.random() * 1.5; // Random frequencies
    this.nucleusMorphFrequency2 = 3 + Math.random() * 2;
    this.nucleusMorphFrequency3 = 4 + Math.random() * 2;
    
    // Initialize random direction
    const angle = Math.random() * Math.PI * 2;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.previousMovementAngle = angle;
    this.smoothedMovementAngle = angle;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public getRadius(): number {
    // Return the total size for collision detection
    return Math.max(this.frontRadius, this.bodyLength);
  }

  /**
   * Get the nucleus position in world coordinates
   * Returns the center point of the nucleus
   */
  public getNucleusPosition(): { x: number; y: number } {
    const maxWidth = this.frontRadius * 0.5;
    const nucleusRadius = maxWidth * 0.75;
    const maxWidthT = 0.2; // Where maximum width occurs
    const nucleusT = maxWidthT;
    
    // Calculate nucleus position in local coordinates
    const frontMostX = this.bodyLength / 2;
    const nucleusBaseX = frontMostX - nucleusT * this.bodyLength;
    
    // Apply swimming wave to nucleus position (same as body)
    const waveLength = 0.7;
    const wavePosition = nucleusT * Math.PI * 2 / waveLength;
    const wavePhase = this.swimmingWavePhase - wavePosition;
    const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5;
    const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
    
    const localX = nucleusBaseX;
    const localY = swimmingWave;
    
    // Transform to world coordinates
    const cos = Math.cos(this.smoothedMovementAngle);
    const sin = Math.sin(this.smoothedMovementAngle);
    const worldX = this.x + localX * cos - localY * sin;
    const worldY = this.y + localX * sin + localY * cos;
    
    return { x: worldX, y: worldY };
  }

  /**
   * Get the nucleus radius (returns long radius for collision detection)
   */
  public getNucleusRadius(): number {
    const maxWidth = this.frontRadius * 0.5;
    const shortRadius = maxWidth * 0.75 * 0.65 * 0.7; // 35% smaller, then 30% width reduction (48.75% * 70% = 34.125% of maxWidth)
    return shortRadius * 2; // Return long radius (twice as long as wide)
  }

  /**
   * Get the stenta's movement angle (for elliptical collision detection)
   */
  public getMovementAngle(): number {
    return this.smoothedMovementAngle;
  }

  /**
   * Check if a point is within the stenta's field of vision (for prey to detect if being hunted)
   * Returns true if the point is within 90 degrees of the stenta's front direction
   */
  public isPointInFieldOfVision(pointX: number, pointY: number): boolean {
    // Get front tip position (where vision extends from)
    const tipPoint = this.calculateTipPoint();
    const cos = Math.cos(this.smoothedMovementAngle);
    const sin = Math.sin(this.smoothedMovementAngle);
    const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
    const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
    
    // Calculate direction from tip to point
    const dx = pointX - tipWorldX;
    const dy = pointY - tipWorldY;
    
    // Calculate angle from front direction to point
    const angleToPoint = Math.atan2(dy, dx);
    let angleDiff = angleToPoint - this.smoothedMovementAngle;
    
    // Normalize angle difference to -PI to PI
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    // Check if within field of vision (±45 degrees)
    const halfFOV = Stenta.FIELD_OF_VISION / 2; // 45 degrees each side
    return Math.abs(angleDiff) <= halfFOV;
  }

  // Get avoidance margin for a point - stronger near the head (front)
  public getAvoidanceMarginForPoint(pointX: number, pointY: number): number {
    // Transform point to stenta's local coordinate system
    const dx = pointX - this.x;
    const dy = pointY - this.y;
    
    // Rotate point to align with stenta's orientation
    const angle = -this.smoothedMovementAngle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    
    const halfLength = this.bodyLength / 2;
    const frontMostX = halfLength;
    
    // Calculate position along body (0 = front/head, 1 = tail)
    const t = (frontMostX - localX) / this.bodyLength;
    
    // Base avoidance margin (similar to zoa avoidance radius)
    const baseMargin = 120; // Similar to zoa's 100px avoidance radius
    
    // Stronger avoidance near head - exponential falloff from front to back
    // Head (t=0): full margin, Tail (t=1): reduced margin
    const headMultiplier = 1.5; // Head is 1.5x more dangerous
    const tailMultiplier = 0.6; // Tail is less dangerous
    const positionFactor = headMultiplier - (headMultiplier - tailMultiplier) * t;
    
    // Clamp t to valid range for calculation
    const clampedT = Math.max(0, Math.min(1, t));
    const margin = baseMargin * (headMultiplier - (headMultiplier - tailMultiplier) * clampedT);
    
    return margin;
  }

  // Check if a point is near any part of the stenta's elongated body
  public isPointNearBody(pointX: number, pointY: number, avoidanceMargin: number = 0): boolean {
    // Transform point to stenta's local coordinate system
    const dx = pointX - this.x;
    const dy = pointY - this.y;
    
    // Rotate point to align with stenta's orientation (rotate by -angle to get local coords)
    const angle = -this.smoothedMovementAngle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    
    // Get position-specific avoidance margin
    const positionMargin = this.getAvoidanceMarginForPoint(pointX, pointY);
    const totalMargin = positionMargin + avoidanceMargin;
    
    // Check if point is within the bounding box (quick rejection)
    const halfLength = this.bodyLength / 2;
    const maxWidth = this.frontRadius * 0.5;
    const margin = maxWidth + totalMargin;
    
    if (localX < -halfLength - margin || localX > halfLength + margin) {
      return false;
    }
    if (Math.abs(localY) > margin) {
      return false;
    }
    
    // Check distance to body shape
    // The body extends from -bodyLength/2 to +bodyLength/2 along X axis
    const frontMostX = halfLength;
    const tailEndX = -halfLength;
    
    // Calculate width at this X position
    const t = (frontMostX - localX) / this.bodyLength; // 0 to 1 from front to back
    
    if (t < 0 || t > 1) {
      return false; // Outside body length
    }
    
    // Width function matching render method
    const maxWidthT = 0.2;
    let width: number;
    
    if (t < maxWidthT) {
      // Front section
      const frontT = t / maxWidthT;
      const easedT = frontT * frontT * (3 - 2 * frontT);
      width = maxWidth * easedT;
    } else {
      // Taper section
      const taperT = (t - maxWidthT) / (1 - maxWidthT);
      const taperCurve = Math.pow(1 - taperT, 1.5);
      width = maxWidth * taperCurve;
    }
    
    // Check if point is within width (with margin)
    const distanceFromCenterline = Math.abs(localY);
    return distanceFromCenterline <= width + totalMargin;
  }

  public isUnderBlob(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < mainBlob.getRadius() * 0.8;
  }
  
  public isCollidingWith(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    if (this.hasBeenScored) return false;
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const combinedRadius = this.getRadius() + mainBlob.getRadius();
    return distance < combinedRadius;
  }

  public startFadeOut(): void {
    this.hasBeenScored = true;
    this.isFadingOut = true;
    this.fadeOutTimer = 0;
  }

  public getFadeOutProgress(): number {
    if (!this.isFadingOut) return 1.0;
    const fadeDuration = 1; // Instant disappear (1ms) - same as worms/germs
    return Math.max(0, 1.0 - (this.fadeOutTimer / fadeDuration));
  }

  public shouldRemove(): boolean {
    return this.isFadingOut && this.fadeOutTimer >= 1; // Remove instantly (same as worms/germs)
  }

  public applyPullForce(pullX: number, pullY: number): void {
    this.pullForceX = pullX;
    this.pullForceY = pullY;
    this.isBeingPulled = true;
  }

  public clearPullForce(): void {
    this.pullForceX = 0;
    this.pullForceY = 0;
    this.isBeingPulled = false;
  }

  /**
   * Set whether the stenta is being attacked (connected to zoa nucleus)
   */
  public setBeingAttacked(attacked: boolean): void {
    if (attacked) {
      this.isBeingAttacked = true;
      this.connectionTimer = Stenta.CONNECTION_PERSIST_TIME; // Reset timer when connection established
    } else {
      // Don't immediately stop - use timer to persist connection
      // This prevents flickering if hairs move slightly away
    }
  }
  
  /**
   * Get the mass removed this update cycle (for zoa growth)
   * Returns the mass removed based on shrink amount
   */
  public getMassRemovedThisFrame(): number {
    return this.massRemovedThisFrame;
  }

  /**
   * Check if the stenta is being attacked
   */
  public isAttacked(): boolean {
    return this.isBeingAttacked;
  }
  
  /**
   * Check if the stenta is small enough to be pulled in (30% of original size)
   */
  public isSmallEnoughToPull(): boolean {
    if (!this.originalBodyRadius) return false;
    return this.bodyRadius <= this.originalBodyRadius * 0.3;
  }

  /**
   * Grow the stenta when consuming a creature (similar to zoa growth)
   */
  public grow(amount: number = 1.2): void {
    this.targetRadius += amount;
    // Update original radius so the 30% threshold scales with growth
    // This means larger stentas take longer for zoa to shrink enough to pull in
    this.originalBodyRadius = this.targetRadius;
  }

  /**
   * Detect creatures in front of the stenta within field of vision
   */
  private detectCreaturesInFront(otherCreatures: Array<{ getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean }>): { getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean } | null {
    const frontAngle = this.smoothedMovementAngle;
    const detectionDistance = Stenta.DETECTION_DISTANCE;
    const halfFOV = Stenta.FIELD_OF_VISION / 2; // 45 degrees each side
    
    let closestCreature: { getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean } | null = null;
    let closestDistance = Infinity;
    
    // Get front tip position (where hair extends from)
    const tipPoint = this.calculateTipPoint();
    const cos = Math.cos(this.smoothedMovementAngle);
    const sin = Math.sin(this.smoothedMovementAngle);
    const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
    const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
    
    for (const creature of otherCreatures) {
      if (creature.shouldRemove()) continue;
      
      const dx = creature.getX() - tipWorldX;
      const dy = creature.getY() - tipWorldY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Check if within detection distance
      if (distance > detectionDistance + creature.getRadius()) continue;
      
      // Calculate angle from front direction to creature
      const angleToCreature = Math.atan2(dy, dx);
      let angleDiff = angleToCreature - frontAngle;
      
      // Normalize angle difference to -PI to PI
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
      
      // Check if within field of vision (±45 degrees)
      if (Math.abs(angleDiff) <= halfFOV) {
        // Within field of vision, check if closest
        if (distance < closestDistance) {
          closestDistance = distance;
          closestCreature = creature;
        }
      }
    }
    
    return closestCreature;
  }

  /**
   * Check if a creature is within reach of the front hair (like zoa's grab system)
   * Returns the creature if it can be grabbed, null otherwise
   * @param creature The creature to check
   * @param isConsuming If true, uses more forgiving range to maintain consumption
   */
  private checkHairGrab(creature: { getX: () => number; getY: () => number; getRadius: () => number }, isConsuming: boolean = false): boolean {
    // Get front tip position (hair base)
    const tipPoint = this.calculateTipPoint();
    const cos = Math.cos(this.smoothedMovementAngle);
    const sin = Math.sin(this.smoothedMovementAngle);
    const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
    const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
    
    // Calculate distance from hair base to creature center
    const dxToCreature = creature.getX() - tipWorldX;
    const dyToCreature = creature.getY() - tipWorldY;
    const distToCreature = Math.sqrt(dxToCreature * dxToCreature + dyToCreature * dyToCreature);
    
    // When consuming, use max hair length as range (more forgiving to prevent bouncing)
    // When not consuming, use strike distance (stricter for initial grab)
    const grabRadius = isConsuming ? Stenta.MAX_HAIR_LENGTH : Stenta.STRIKE_DISTANCE;
    if (distToCreature > grabRadius + creature.getRadius()) {
      return false; // Too far to grab
    }
    
    // When consuming, be more forgiving with angle check (allow wider angle)
    // When not consuming, use strict 90 degree field of vision
    const angleToCreature = Math.atan2(dyToCreature, dxToCreature);
    let angleDiff = angleToCreature - this.smoothedMovementAngle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    const halfFOV = isConsuming ? Math.PI : (Stenta.FIELD_OF_VISION / 2); // Full 180 degrees when consuming, 45 degrees when not
    if (Math.abs(angleDiff) > halfFOV) {
      return false; // Not in front (or not in acceptable range when consuming)
    }
    
    return true; // Within reach and in acceptable angle
  }

  /**
   * Check if hair end is touching the creature (for consumption)
   */
  private isHairTouchingCreature(creature: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    // Get front tip position (hair base)
    const tipPoint = this.calculateTipPoint();
    const cos = Math.cos(this.smoothedMovementAngle);
    const sin = Math.sin(this.smoothedMovementAngle);
    const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
    const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
    
    // Calculate hair end position (extended toward creature)
    const dxToCreature = creature.getX() - tipWorldX;
    const dyToCreature = creature.getY() - tipWorldY;
    const distToCreature = Math.sqrt(dxToCreature * dxToCreature + dyToCreature * dyToCreature);
    
    // Hair extends toward creature, up to max length
    const maxHairLength = Stenta.MAX_HAIR_LENGTH;
    const hairLength = Math.min(maxHairLength, distToCreature);
    const hairEndX = tipWorldX + (dxToCreature / distToCreature) * hairLength;
    const hairEndY = tipWorldY + (dyToCreature / distToCreature) * hairLength;
    
    // Check if hair end is within creature's radius
    const dx = creature.getX() - hairEndX;
    const dy = creature.getY() - hairEndY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    return distance <= creature.getRadius() + 1.0; // Small tolerance
  }

  public update(deltaTime: number, otherCreatures: Array<{ getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean }>, mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    if (this.isFadingOut) {
      // Continue updating fade timer (deltaTime is in milliseconds, same as worms/germs)
      this.fadeOutTimer += deltaTime; // Keep in milliseconds for instant removal
      // Stop being attacked during fade out to prevent further shrinking
      this.isBeingAttacked = false;
      // Still update morphing for visual continuity during fade
      this.morphTime += deltaTime * 0.001;
      this.wavePhase += deltaTime * this.waveSpeed;
      this.tailWavePhase += deltaTime * this.tailWaveSpeed;
      this.morphPhase1 += deltaTime * this.morphSpeed1;
      this.morphPhase2 += deltaTime * this.morphSpeed2;
      this.morphPhase3 += deltaTime * this.morphSpeed3;
      this.nucleusMorphPhase1 += deltaTime * this.nucleusMorphSpeed1;
      this.nucleusMorphPhase2 += deltaTime * this.nucleusMorphSpeed2;
      this.nucleusMorphPhase3 += deltaTime * this.nucleusMorphSpeed3;
      return;
    }

    // Update connection timer - persist connection for a short time even if hairs move away
    if (this.connectionTimer > 0) {
      this.connectionTimer -= deltaTime;
      if (this.connectionTimer <= 0) {
        // Timer expired - stop being attacked if not actively connected
        // (will be reset if setBeingAttacked(true) is called)
        this.isBeingAttacked = false;
      }
    }
    
    // Reset mass removed this frame
    this.massRemovedThisFrame = 0;
    
    // Shrink if being attacked by zoa (continue shrinking as long as connected)
    // Stop shrinking when it reaches 30% size - then it can be pulled in like worms/germs
    if (this.isBeingAttacked && !this.isSmallEnoughToPull()) {
      const shrinkAmount = this.shrinkRate * deltaTime * 0.001; // Convert to seconds
      
      // Calculate mass removed before shrinking (for zoa growth)
      // Mass is approximated as radius^2 (area-based for 2D)
      const oldRadius = this.bodyRadius;
      const oldMass = oldRadius * oldRadius;
      
      // Shrink the stenta, but don't go below 30% of original size
      const minSize = this.originalBodyRadius * 0.3;
      const targetRadius = Math.max(minSize, this.bodyRadius - shrinkAmount);
      
      this.bodyRadius = targetRadius;
      this.targetRadius = targetRadius; // Update target radius so it doesn't grow back
      this.bodyLength = Math.max(this.originalBodyLength * 0.3, this.bodyLength - shrinkAmount * 4.5); // Maintain aspect ratio
      this.frontRadius = this.bodyRadius * 0.8; // Maintain front radius ratio
      
      // Calculate mass removed (store for zoa to consume)
      const newRadius = this.bodyRadius;
      const newMass = newRadius * newRadius;
      this.massRemovedThisFrame = oldMass - newMass;
      
      // Stop being attacked when we reach 30% size - switch to pull-in mode
      if (this.bodyRadius <= minSize) {
        this.isBeingAttacked = false;
        this.connectionTimer = 0;
      }
    }

    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Update wave phase for body wave animation
    this.wavePhase += deltaTime * this.waveSpeed;
    
    // Update tail wave phase
    this.tailWavePhase += deltaTime * this.tailWaveSpeed;
    
    // Update multiple morphing phases for continuous edge morphing
    this.morphPhase1 += deltaTime * this.morphSpeed1;
    this.morphPhase2 += deltaTime * this.morphSpeed2;
    this.morphPhase3 += deltaTime * this.morphSpeed3;
    
    // Update nucleus morphing phases (independent, random motion)
    this.nucleusMorphPhase1 += deltaTime * this.nucleusMorphSpeed1;
    this.nucleusMorphPhase2 += deltaTime * this.nucleusMorphSpeed2;
    this.nucleusMorphPhase3 += deltaTime * this.nucleusMorphSpeed3;
    
    // Calculate current movement angle FIRST (needed for turning detection)
    const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    let currentMovementAngle: number;
    if (currentSpeed > 0.001) {
      currentMovementAngle = Math.atan2(this.vy, this.vx);
    } else {
      currentMovementAngle = this.previousMovementAngle;
    }
    
    // Detect if turning and calculate turn curve
    let angleDiff = currentMovementAngle - this.previousMovementAngle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    this.isTurning = Math.abs(angleDiff) > this.turnThreshold;
    
    // Update swimming wave phase for snake/eel-like motion
    this.swimmingWavePhase += deltaTime * this.swimmingWaveSpeed;
    
    // Update swimming wave amplitude based on turning
    if (this.isTurning && currentSpeed > 0.001) {
      // Increase wave amplitude when turning (snake swimming motion)
      const maxTurnAngle = Math.PI / 4;
      const normalizedTurnAmount = Math.min(Math.abs(angleDiff) / maxTurnAngle, 1.0);
      this.targetSwimmingWaveAmplitude = normalizedTurnAmount * 0.3; // Reduced back to subtle wave
    } else {
      // Reduce wave amplitude when not turning (minimal idle motion)
      this.targetSwimmingWaveAmplitude = 0.05; // Very subtle idle motion
    }
    
    // Smoothly interpolate swimming wave amplitude
    const waveAmplitudeSmoothing = 0.1;
    this.swimmingWaveAmplitude += (this.targetSwimmingWaveAmplitude - this.swimmingWaveAmplitude) * waveAmplitudeSmoothing;
    
    // Calculate turn curve - curl the back portion in an arc when turning
    if (this.isTurning && currentSpeed > 0.001) {
      // Turn direction: positive = right turn, negative = left turn
      this.turnDirection = Math.sign(angleDiff);
      // Curve amount based on angle difference (how much it's turning)
      // Normalize angle difference to 0-1 range (max turn is 45 degrees)
      const maxTurnAngle = Math.PI / 4; // 45 degrees max
      const normalizedTurnAmount = Math.min(Math.abs(angleDiff) / maxTurnAngle, 1.0);
      // Target curve: stronger curve for larger turns, curve in turn direction
      // Make it much more pronounced for visible curling
      const curveAmount = normalizedTurnAmount; // Linear for responsive curve
      this.targetTurnCurve = curveAmount * this.turnDirection * 1.2; // Increased to 1.2 for much more apparent curve
    } else {
      // Not turning - straighten out smoothly
      this.turnDirection = 0;
      this.targetTurnCurve = 0;
    }
    
    // Smoothly interpolate turn curve for fluid motion
    // Much slower response for smoother, more graceful turning
    const curveSmoothing = this.isTurning ? 0.08 : 0.05; // Slower response for smoother turning
    this.turnCurve += (this.targetTurnCurve - this.turnCurve) * curveSmoothing;
    
    // Smoothly interpolate movement angle for rendering (very slow for smooth turning)
    const angleSmoothingFactor = 0.0075; // Half speed turning - reduced from 0.015
    let smoothedAngleDiff = currentMovementAngle - this.smoothedMovementAngle;
    while (smoothedAngleDiff > Math.PI) smoothedAngleDiff -= 2 * Math.PI;
    while (smoothedAngleDiff < -Math.PI) smoothedAngleDiff += 2 * Math.PI;
    
    // Limit turn rate to prevent sharp turns (max 20 degrees per update for very smooth turns)
    const maxTurnPerUpdate = Math.PI / 9; // 20 degrees max (reduced from 30 for slower turning)
    smoothedAngleDiff = Math.max(-maxTurnPerUpdate, Math.min(maxTurnPerUpdate, smoothedAngleDiff));
    
    this.smoothedMovementAngle += smoothedAngleDiff * angleSmoothingFactor;
    while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
    while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
    
    // Update previous movement angle
    this.previousMovementAngle = currentMovementAngle;
    
    // Avoidance logic (similar to worms but with larger radius)
    // Stentas only avoid other stentas and main blob, NOT worms/germs (those are prey)
    // Avoid other stentas by half a body length
    const avoidanceRadius = this.bodyLength * 0.5;
    const mainBlobAvoidanceRadius = 150; // Larger avoidance radius
    const blobMaxSpeed = 0.06;
    const maxAvoidanceSpeed = blobMaxSpeed * 1.5 * 0.7; // 30% slower evasion speed (was 1.5x, now 1.05x)
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other stentas only (not worms/germs - they're prey!)
    for (const other of otherCreatures) {
      if (other.shouldRemove()) continue;
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance < 0.1) continue; // Skip self
      
      // Check if this is a stenta (has getNucleusPosition method) - only avoid stentas
      const otherAsAny = other as any;
      if (otherAsAny.getNucleusPosition && typeof otherAsAny.getNucleusPosition === 'function') {
        // Avoid other stentas
        if (distance < avoidanceRadius && distance > 0) {
          const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius;
          avoidanceX -= (dx / distance) * avoidanceStrength;
          avoidanceY -= (dy / distance) * avoidanceStrength;
          hasAvoidance = true;
        }
      }
      // Don't avoid worms/germs - they're prey!
    }
    
    // Avoid main blob (but NOT when actively hunting prey)
    // Hunting takes priority over blob avoidance
    const isActivelyHunting = this.consumingCreature !== null || this.targetCreature !== null;
    
    if (mainBlob && !isActivelyHunting) {
      const dx = mainBlob.getX() - this.x;
      const dy = mainBlob.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance < mainBlobAvoidanceRadius && distance > 0) {
        const avoidanceStrength = (mainBlobAvoidanceRadius - distance) / mainBlobAvoidanceRadius;
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
        
        const proximityFactor = 1.0 - (distance / mainBlobAvoidanceRadius);
        this.currentSpeed = this.baseSpeed + (maxAvoidanceSpeed - this.baseSpeed) * proximityFactor;
        this.speed = this.currentSpeed;
      } else {
        this.currentSpeed = this.baseSpeed;
        this.speed = this.currentSpeed;
      }
    } else if (!isActivelyHunting) {
      this.currentSpeed = this.baseSpeed;
      this.speed = this.currentSpeed;
    }
    // If actively hunting, speed is set by hunting logic below
    
    // PREDATOR BEHAVIOR: Detect and hunt creatures (like zoa's grab system)
    // Filter out stentas and main blob from potential prey (only hunt worms and germs)
    const potentialPrey = otherCreatures.filter(c => {
      // Skip stentas (they're predators, not prey)
      // We can identify stentas by checking if they have getNucleusPosition method
      const asAny = c as any;
      return !asAny.getNucleusPosition && !c.shouldRemove();
    });
    
    // First, check for long-range detection (5 hair lengths in front, 90 degree FOV)
    const detectedPrey = this.detectCreaturesInFront(potentialPrey);
    
    // Check for creatures within hair grab range (like zoa's updateGrabStates)
    let closestPrey: any | null = null;
    let closestDistance = Infinity;
    
    for (const creature of potentialPrey) {
      if (creature.shouldRemove()) continue;
      
      // Check if creature is within grab range (like zoa checks grabRadius)
      if (this.checkHairGrab(creature)) {
        // Get distance to creature
        const tipPoint = this.calculateTipPoint();
        const cos = Math.cos(this.smoothedMovementAngle);
        const sin = Math.sin(this.smoothedMovementAngle);
        const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
        const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
        
        const dx = creature.getX() - tipWorldX;
        const dy = creature.getY() - tipWorldY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < closestDistance) {
          closestDistance = distance;
          closestPrey = creature;
        }
      }
    }
    
    // Handle consumption if currently consuming
    if (this.consumingCreature) {
      // Store prey position before checking if it's removed (for post-consumption turn)
      const preyX = this.consumingCreature.getX();
      const preyY = this.consumingCreature.getY();
      
      // Check if still within grab range and in front (use forgiving range when consuming)
      if (this.consumingCreature.shouldRemove() || !this.checkHairGrab(this.consumingCreature, true)) {
        // Stop consuming if creature is removed or out of reach/not in front
        // Turn slightly away from where the prey was and move on
        const tipPoint = this.calculateTipPoint();
        const cos = Math.cos(this.smoothedMovementAngle);
        const sin = Math.sin(this.smoothedMovementAngle);
        const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
        const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
        
        // Calculate direction away from prey (turn 30-45 degrees away from prey direction)
        const dx = preyX - tipWorldX;
        const dy = preyY - tipWorldY;
        const distToPrey = Math.sqrt(dx * dx + dy * dy);
        
        if (distToPrey > 0) {
          // Calculate angle to prey
          const angleToPrey = Math.atan2(dy, dx);
          
          // Turn away from prey: rotate 30-45 degrees perpendicular to the prey direction
          // Choose random side (left or right) to turn away
          const turnDirection = Math.random() > 0.5 ? 1 : -1; // 1 = right, -1 = left
          const turnAmount = turnDirection * (Math.random() > 0.5 ? Math.PI / 6 : Math.PI / 4); // 30 or 45 degrees
          const turnAwayAngle = angleToPrey + turnAmount;
          
          // Smoothly turn toward the away angle
          let angleDiff = turnAwayAngle - this.smoothedMovementAngle;
          while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
          while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
          
          // Turn up to 45 degrees per update
          const maxTurn = Math.PI / 4;
          const clampedTurn = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
          this.smoothedMovementAngle += clampedTurn * 0.15; // Smooth turn
          while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
          while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
        }
        
        this.consumingCreature = null;
        this.targetHairExtension = 0;
        this.currentSpeed = this.baseSpeed;
        this.speed = this.currentSpeed;
      } else {
        // Continue consuming - shrink the victim quickly
        const shrinkAmount = this.consumptionShrinkRate * deltaTime * 0.001; // Convert to seconds
        if (this.consumingCreature.shrink && typeof this.consumingCreature.shrink === 'function') {
          // Get current radius before shrinking to calculate mass
          const preyRadiusBefore = this.consumingCreature.getRadius();
          const preyMassBefore = preyRadiusBefore * preyRadiusBefore;
          
          this.consumingCreature.shrink(shrinkAmount);
          
          // Calculate mass consumed (after shrinking)
          const preyRadiusAfter = this.consumingCreature.getRadius();
          const preyMassAfter = preyRadiusAfter * preyRadiusAfter;
          const massConsumed = preyMassBefore - preyMassAfter;
          
          // Grow stenta proportionally to mass consumed
          // Add a percentage (25%) of consumed mass to stenta's mass
          if (massConsumed > 0) {
            const stentaCurrentRadius = this.bodyRadius;
            const stentaCurrentMass = stentaCurrentRadius * stentaCurrentRadius;
            const massToAdd = massConsumed * 0.25; // 25% of consumed mass
            const stentaNewMass = stentaCurrentMass + massToAdd;
            const stentaNewRadius = Math.sqrt(stentaNewMass);
            const radiusIncrease = stentaNewRadius - stentaCurrentRadius;
            
            // Grow by the radius increase (smooth and proportional)
            if (radiusIncrease > 0) {
              this.grow(radiusIncrease);
            }
          }
        }
        
        // Extend hair toward creature (like zoa extends hairs toward grabbed creatures)
        const tipPoint = this.calculateTipPoint();
        const cos = Math.cos(this.smoothedMovementAngle);
        const sin = Math.sin(this.smoothedMovementAngle);
        const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
        const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
        
        const dx = this.consumingCreature.getX() - tipWorldX;
        const dy = this.consumingCreature.getY() - tipWorldY;
        const distToCreature = Math.sqrt(dx * dx + dy * dy);
        
        // Extend hair based on distance (closer = more extended, up to max)
        const maxHairLength = Stenta.MAX_HAIR_LENGTH;
        const extensionFactor = Math.min(1.0, distToCreature / maxHairLength);
        this.targetHairExtension = extensionFactor;
        
        // Turn toward creature to maintain connection smoothly
        const targetAngle = Math.atan2(dy, dx);
        let angleDiff = targetAngle - this.smoothedMovementAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Smooth turning: use adaptive turn rate for smooth connection maintenance
        const maxTurnAngle = Math.PI / 4; // 45 degrees max per update
        const absAngleDiff = Math.abs(angleDiff);
        let turnRate: number;
        
        if (absAngleDiff < Math.PI / 12) { // Less than 15 degrees
          turnRate = 0.2; // Smooth for small corrections
        } else if (absAngleDiff < Math.PI / 6) { // Less than 30 degrees
          turnRate = 0.12; // Medium speed
        } else {
          turnRate = 0.08; // Slower for large turns
        }
        
        // Clamp turn amount to max turn angle
        const turnAmount = Math.max(-maxTurnAngle, Math.min(maxTurnAngle, angleDiff));
        this.smoothedMovementAngle += turnAmount * turnRate; // Smooth turning to maintain connection
        while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
        while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
        
        // Slow down when consuming (more precise)
        this.currentSpeed = this.baseSpeed * 0.7; // 30% slower when consuming
        this.speed = this.currentSpeed;
      }
    } else if (closestPrey) {
      // Found a creature within grab range - check if hair can touch it
      if (this.isHairTouchingCreature(closestPrey)) {
        // Start consuming (like zoa grabs with 2+ hairs)
        const asAny = closestPrey as any;
        if (asAny.shrink && typeof asAny.shrink === 'function') {
          this.consumingCreature = asAny;
        }
      } else {
        // Move toward target - within grab range but not touching yet
        this.targetCreature = closestPrey;
        
        const tipPoint = this.calculateTipPoint();
        const cos = Math.cos(this.smoothedMovementAngle);
        const sin = Math.sin(this.smoothedMovementAngle);
        const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
        const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
        
        const dx = closestPrey.getX() - tipWorldX;
        const dy = closestPrey.getY() - tipWorldY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Only extend hair if within 2.5 hair lengths of creature's edge
        const conservativeStrikeDistance = Stenta.BASE_HAIR_LENGTH * 2.5; // 32.5 units
        const distanceToEdge = distance - closestPrey.getRadius(); // Distance from tip to creature edge
        if (distanceToEdge <= conservativeStrikeDistance && distanceToEdge > 0) {
          // Very close - extend hair toward creature (proportional to distance to edge)
          const maxHairLength = Stenta.MAX_HAIR_LENGTH;
          const extensionFactor = Math.min(1.0, distanceToEdge / maxHairLength);
          this.targetHairExtension = extensionFactor;
        } else {
          // Still approaching - keep hair retracted
          this.targetHairExtension = 0;
        }
        
        // Turn toward target smoothly
        const targetAngle = Math.atan2(dy, dx);
        let angleDiff = targetAngle - this.smoothedMovementAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Smooth turning: use a gradual turn rate that scales with angle difference
        const maxTurnAngle = Math.PI / 4; // 45 degrees max per update
        const absAngleDiff = Math.abs(angleDiff);
        
        // Calculate turn rate: faster for small corrections, slower for large turns
        let turnRate: number;
        if (absAngleDiff < Math.PI / 12) { // Less than 15 degrees
          turnRate = 0.15; // Smooth for small corrections
        } else if (absAngleDiff < Math.PI / 6) { // Less than 30 degrees
          turnRate = 0.1; // Medium speed
        } else {
          turnRate = 0.08; // Slower for large turns
        }
        
        // Clamp turn amount to max turn angle
        const turnAmount = Math.max(-maxTurnAngle, Math.min(maxTurnAngle, angleDiff));
        this.smoothedMovementAngle += turnAmount * turnRate; // Smooth turning
        while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
        while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
        
        // Increase speed when hunting
        this.currentSpeed = this.baseSpeed * 1.8; // Increased from 1.5 for faster pursuit
        this.speed = this.currentSpeed;
      }
    } else if (detectedPrey) {
      // Detected prey at longer range (within 7 hair lengths, 90 degree FOV)
      // Pursue it by turning and moving toward it
      this.targetCreature = detectedPrey;
      
      const tipPoint = this.calculateTipPoint();
      const cos = Math.cos(this.smoothedMovementAngle);
      const sin = Math.sin(this.smoothedMovementAngle);
      const tipWorldX = this.x + tipPoint.x * cos - tipPoint.y * sin;
      const tipWorldY = this.y + tipPoint.x * sin + tipPoint.y * cos;
      
      const dx = detectedPrey.getX() - tipWorldX;
      const dy = detectedPrey.getY() - tipWorldY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Turn toward detected prey smoothly
      const targetAngle = Math.atan2(dy, dx);
      let angleDiff = targetAngle - this.smoothedMovementAngle;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
      
      // Smooth turning: use a gradual turn rate that scales with angle difference
      const maxTurnAngle = Math.PI / 4; // 45 degrees max per update
      const absAngleDiff = Math.abs(angleDiff);
      
      // Calculate turn rate: faster for small corrections, slower for large turns
      let turnRate: number;
      if (absAngleDiff < Math.PI / 12) { // Less than 15 degrees
        turnRate = 0.15; // Smooth for small corrections
      } else if (absAngleDiff < Math.PI / 6) { // Less than 30 degrees
        turnRate = 0.1; // Medium speed
      } else {
        turnRate = 0.08; // Slower for large turns
      }
      
      // Clamp turn amount to max turn angle
      const turnAmount = Math.max(-maxTurnAngle, Math.min(maxTurnAngle, angleDiff));
      this.smoothedMovementAngle += turnAmount * turnRate; // Smooth turning
      while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
      while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
      
      // Increase speed when hunting
      this.currentSpeed = this.baseSpeed * 1.8; // Increased from 1.5 for faster pursuit
      this.speed = this.currentSpeed;
      
      // Only extend hair if within 2.5 hair lengths of creature's edge
      const conservativeStrikeDistance = Stenta.BASE_HAIR_LENGTH * 2.5; // 32.5 units
      const distanceToEdge = distance - detectedPrey.getRadius(); // Distance from tip to creature edge
      if (distanceToEdge <= conservativeStrikeDistance && distanceToEdge > 0) {
        // Very close - extend hair toward prey (proportional to distance to edge)
        const maxHairLength = Stenta.MAX_HAIR_LENGTH;
        const extensionFactor = Math.min(1.0, distanceToEdge / maxHairLength);
        this.targetHairExtension = extensionFactor;
      } else {
        // Still approaching - keep hair retracted during pursuit
        this.targetHairExtension = 0;
      }
    } else {
      // No target - retract hair
      this.targetCreature = null;
      this.targetHairExtension = 0;
    }
    
    // Smoothly interpolate hair extension (faster when consuming for quick connection)
    const hairExtensionSmoothing = this.consumingCreature ? 0.3 : 0.1; // Faster extension when consuming
    this.hairExtension += (this.targetHairExtension - this.hairExtension) * hairExtensionSmoothing;
    
    // Smoothly animate radius growth towards target radius
    const radiusSmoothingFactor = 0.008; // Very slow, smooth growth animation (reduced from 0.015)
    if (Math.abs(this.targetRadius - this.bodyRadius) > 0.01) {
      const oldRadius = this.bodyRadius;
      this.bodyRadius += (this.targetRadius - this.bodyRadius) * radiusSmoothingFactor;
      // Update length proportionally
      const growthRatio = this.bodyRadius / oldRadius;
      this.bodyLength *= growthRatio;
      this.frontRadius = this.bodyRadius * 0.8; // Maintain front radius ratio
    } else {
      this.bodyRadius = this.targetRadius; // Snap to target when very close
    }
    
    // Update direction change timer
    this.directionChangeTimer += deltaTime;
    
    // Check edges
    // When hunting/consuming, use smaller margin to allow getting close to edges for consumption
    // Otherwise use normal margin for edge avoidance
    const edgeMargin = isActivelyHunting ? Math.max(this.frontRadius, 20) : (this.getRadius() + 5);
    const nearLeftEdge = this.x - edgeMargin < 0;
    const nearRightEdge = this.x + edgeMargin > this.maxWidth;
    const nearTopEdge = this.y - edgeMargin < 0;
    const nearBottomEdge = this.y + edgeMargin > this.maxHeight;
    const nearEdge = nearLeftEdge || nearRightEdge || nearTopEdge || nearBottomEdge;
    
    // Change direction if needed (slower turning) - but don't override predator behavior
    // Allow edge approach when actively hunting/consuming
    if (!isActivelyHunting && (nearEdge || hasAvoidance || this.directionChangeTimer >= this.directionChangeInterval)) {
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentAngle: number;
      if (currentSpeed > 0.001) {
        currentAngle = Math.atan2(this.vy, this.vx);
      } else {
        currentAngle = Math.random() * Math.PI * 2;
      }
      
      let newAngle: number;
      
      if (hasAvoidance) {
        const avoidanceAngle = Math.atan2(avoidanceY, avoidanceX);
        let angleDiff = avoidanceAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Maximum turn is 45 degrees
        const maxTurn = Math.PI / 4; // 45 degrees max
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        newAngle = currentAngle + angleDiff;
      } else if (nearEdge) {
        let awayX = 0;
        let awayY = 0;
        
        if (nearLeftEdge) awayX += 1;
        if (nearRightEdge) awayX -= 1;
        if (nearTopEdge) awayY += 1;
        if (nearBottomEdge) awayY -= 1;
        
        const desiredAngle = Math.atan2(awayY, awayX);
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        const maxTurn = Math.PI / 4; // 45 degrees max
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        newAngle = currentAngle + angleDiff;
      } else {
        // Random direction change within ±45 degrees max
        const maxTurn = Math.PI / 4; // 45 degrees max
        const randomOffset = (Math.random() - 0.5) * 2 * maxTurn;
        newAngle = currentAngle + randomOffset;
      }
      
      // Gradually move smoothedMovementAngle towards new angle (for smooth turning)
      // This ensures head leads and tail follows naturally
      const targetAngleDiff = newAngle - this.smoothedMovementAngle;
      let normalizedTargetDiff = targetAngleDiff;
      while (normalizedTargetDiff > Math.PI) normalizedTargetDiff -= 2 * Math.PI;
      while (normalizedTargetDiff < -Math.PI) normalizedTargetDiff += 2 * Math.PI;
      
      // Gradually turn towards new angle (very slow and smooth)
      const turnSmoothing = 0.01; // Half speed turn rate - reduced from 0.02
      this.smoothedMovementAngle += normalizedTargetDiff * turnSmoothing;
      while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
      while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
      
      if (this.directionChangeTimer >= this.directionChangeInterval) {
        this.directionChangeTimer = 0;
        this.directionChangeInterval = 3000 + Math.random() * 4000;
      }
    }
    
    // Always align velocity with smoothed movement angle (head direction)
    // This ensures movement is always forward (away from tail)
    const targetVx = Math.cos(this.smoothedMovementAngle) * this.speed;
    const targetVy = Math.sin(this.smoothedMovementAngle) * this.speed;
    
    // Smoothly interpolate velocity towards target (faster when hunting for responsiveness)
    const velocitySmoothing = this.targetCreature ? 0.3 : 0.1; // Faster response when hunting
    this.vx += (targetVx - this.vx) * velocitySmoothing;
    this.vy += (targetVy - this.vy) * velocitySmoothing;
    
    // Apply pull force if being pulled
    if (this.isBeingPulled) {
      const pullSpeed = 0.05; // Slower pull due to larger size
      this.x += this.pullForceX * pullSpeed * deltaTime;
      this.y += this.pullForceY * pullSpeed * deltaTime;
      this.clearPullForce();
    } else {
      // Normal movement
      this.x += this.vx * deltaTime;
      this.y += this.vy * deltaTime;
    }
    
    // Bounce off edges
    // When hunting/consuming, use smaller collision radius to allow getting closer to edges
    const collisionRadius = isActivelyHunting ? Math.max(this.frontRadius, 20) : this.getRadius();
    
    if (this.x - collisionRadius < 0) {
      this.x = collisionRadius;
      this.vx = Math.abs(this.vx);
    }
    if (this.x + collisionRadius > this.maxWidth) {
      this.x = this.maxWidth - collisionRadius;
      this.vx = -Math.abs(this.vx);
    }
    if (this.y - collisionRadius < 0) {
      this.y = collisionRadius;
      this.vy = Math.abs(this.vy);
    }
    if (this.y + collisionRadius > this.maxHeight) {
      this.y = this.maxHeight - collisionRadius;
      this.vy = -Math.abs(this.vy);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const savedAlpha = ctx.globalAlpha;
    const fadeProgress = this.getFadeOutProgress();
    ctx.globalAlpha = 0.75 * fadeProgress;
    
    const movementAngle = this.smoothedMovementAngle;
    
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(movementAngle);
    
    // Create one continuous shape: rounded front smoothly tapering to point at back
    // Like a sperm cell - smooth, continuous, thinner near head
    const numSegments = 50; // More segments for smooth continuous curve
    const bodyPoints: { x: number; y: number }[] = [];
    
    // Calculate dimensions - one continuous shape
    const frontMostX = this.bodyLength / 2;
    const tailEndX = -this.bodyLength / 2;
    
    // Generate top side - one continuous curve from front to back
    for (let i = 0; i <= numSegments; i++) {
      const t = i / numSegments; // 0 to 1 from front to back
      
      // Base position along the length (before curve)
      const baseX = frontMostX - t * this.bodyLength;
      
      // Width function: smooth continuous curve like a sperm cell
      // Thinner near head, smooth continuous taper to tail
      let width: number;
      
      // Use a smooth sigmoid-like curve for natural sperm cell shape
      // Maximum width is at about 20% from front, then smooth taper
      const maxWidthT = 0.2; // Where maximum width occurs
      const maxWidth = this.frontRadius * 0.5; // Thinner maximum width
      const tipRadius = 2.0; // Slightly more rounded tip where hair connects
      
      if (t < maxWidthT) {
        // Front section - smooth curve from rounded tip to max width
        const frontT = t / maxWidthT;
        // Smooth easing curve for rounded front
        const easedT = frontT * frontT * (3 - 2 * frontT); // Smoothstep
        // Start with small rounded tip, then ease to max width
        width = tipRadius + (maxWidth - tipRadius) * easedT;
      } else {
        // Smooth continuous taper from max width to zero
        const taperT = (t - maxWidthT) / (1 - maxWidthT); // 0 to 1
        // Smooth exponential taper for natural sperm-like shape
        const taperCurve = Math.pow(1 - taperT, 1.5); // Smooth curve
        width = maxWidth * taperCurve;
      }
      
      // Add multiple wave frequencies for continuous morphing
      // Waves push edges in and out while maintaining general shape
      const wave1 = Math.sin(this.morphPhase1 + t * Math.PI * this.morphFrequency1) * 0.15;
      const wave2 = Math.sin(this.morphPhase2 + t * Math.PI * this.morphFrequency2) * 0.1;
      const wave3 = Math.sin(this.morphPhase3 + t * Math.PI * this.morphFrequency3) * 0.08;
      const combinedWave = (wave1 + wave2 + wave3) * width; // Scale by width for proportional morphing
      
      // Apply snake/eel-like swimming wave - S-curve that propagates along body
      // Create a sine wave pattern that creates the swimming motion
      let swimmingX = baseX;
      let swimmingY = 0;
      
      // Wave propagates from head to tail (t=0 is head, t=1 is tail)
      // Use a sine wave with phase that propagates along the body
      const waveLength = 0.7; // Longer wavelength for smoother, less pronounced curve
      const wavePosition = t * Math.PI * 2 / waveLength; // Position along wave
      const wavePhase = this.swimmingWavePhase - wavePosition; // Propagating wave phase
      
      // Swimming wave amplitude - subtle S-curve for natural motion
      const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5; // Reduced for subtle wave
      
      // Create S-curve: sine wave perpendicular to forward direction
      // The wave creates the snake-like side-to-side motion
      const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
      
      // When turning, add directional bias to the wave (tail follows turn direction)
      let turnBias = 0;
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001) {
        // Bias the wave in the turn direction, stronger towards tail (tail lags behind)
        const turnStrength = Math.abs(this.turnCurve);
        // Tail bias increases quadratically - tail follows head's direction change
        // Only apply to back 75% of body, with stronger effect at tail
        if (t > 0.25) {
          const backT = (t - 0.25) / 0.75; // 0 to 1 for back portion
          const tailBias = backT * backT; // Quadratic increase towards tail
          turnBias = this.turnDirection * turnStrength * tailBias * this.bodyLength * 0.4; // Subtle but visible
        }
      }
      
      // Apply swimming wave - creates S-curve motion
      swimmingY = swimmingWave + turnBias;
      
      // Also shift X slightly to follow the curve (creates arc shape)
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001 && t > 0.25) {
        const backT = (t - 0.25) / 0.75;
        const arcXShift = -Math.abs(this.turnCurve) * backT * backT * this.bodyLength * 0.4;
        swimmingX = baseX + arcXShift;
      }
      
      // Final position: swimming wave + edge morphing
      const x = swimmingX;
      const y = swimmingY - width + combinedWave;
      
      bodyPoints.push({ x, y });
    }
    
    // Generate bottom side - reverse order for continuous shape
    for (let i = numSegments; i >= 0; i--) {
      const t = i / numSegments; // 0 to 1 from front to back
      
      // Base position along the length (before curve)
      const baseX = frontMostX - t * this.bodyLength;
      
      // Same width function as top - smooth continuous curve
      const maxWidthT = 0.2;
      const maxWidth = this.frontRadius * 0.5;
      const tipRadius = 2.0; // Slightly more rounded tip where hair connects
      
      let width: number;
      if (t < maxWidthT) {
        const frontT = t / maxWidthT;
        const easedT = frontT * frontT * (3 - 2 * frontT);
        // Start with small rounded tip, then ease to max width
        width = tipRadius + (maxWidth - tipRadius) * easedT;
      } else {
        const taperT = (t - maxWidthT) / (1 - maxWidthT);
        const taperCurve = Math.pow(1 - taperT, 1.5);
        width = maxWidth * taperCurve;
      }
      
      // Add multiple wave frequencies for continuous morphing (opposite phase for bottom)
      const wave1 = Math.sin(this.morphPhase1 + t * Math.PI * this.morphFrequency1) * 0.15;
      const wave2 = Math.sin(this.morphPhase2 + t * Math.PI * this.morphFrequency2) * 0.1;
      const wave3 = Math.sin(this.morphPhase3 + t * Math.PI * this.morphFrequency3) * 0.08;
      const combinedWave = (wave1 + wave2 + wave3) * width;
      
      // Apply snake/eel-like swimming wave (same as top)
      let swimmingX = baseX;
      let swimmingY = 0;
      
      // Same wave calculation as top side
      const waveLength = 0.7; // Longer wavelength for smoother curve
      const wavePosition = t * Math.PI * 2 / waveLength;
      const wavePhase = this.swimmingWavePhase - wavePosition;
      const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5; // Subtle wave
      const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
      
      let turnBias = 0;
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001) {
        const turnStrength = Math.abs(this.turnCurve);
        // Tail bias - only apply to back 75% of body, stronger at tail
        if (t > 0.25) {
          const backT = (t - 0.25) / 0.75; // 0 to 1 for back portion
          const tailBias = backT * backT; // Quadratic increase towards tail
          turnBias = this.turnDirection * turnStrength * tailBias * this.bodyLength * 0.4; // Subtle but visible
        }
      }
      
      swimmingY = swimmingWave + turnBias;
      
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001 && t > 0.25) {
        const backT = (t - 0.25) / 0.75;
        const arcXShift = -Math.abs(this.turnCurve) * backT * backT * this.bodyLength * 0.4;
        swimmingX = baseX + arcXShift;
      }
      
      // Final position: swimming wave + edge morphing
      const x = swimmingX;
      const y = swimmingY + width + combinedWave;
      
      bodyPoints.push({ x, y });
    }
    
    // Draw gradient layers for depth
    const gradientLayers = 5;
    const maxInset = Math.min(this.frontRadius / 3, this.bodyLength / 20);
    
    // Base color - darker (innermost)
    const baseR = Math.max(0, this.fillR - 55);
    const baseG = Math.max(0, this.fillG - 55);
    const baseB = Math.max(0, this.fillB - 55);
    
    // Lightest color at edges
    const lightR = Math.min(255, this.fillR + 30);
    const lightG = Math.min(255, this.fillG + 30);
    const lightB = Math.min(255, this.fillB + 30);
    
    // Draw gradient layers - one continuous shape
    for (let layer = gradientLayers; layer >= 0; layer--) {
      const insetProgress = layer / gradientLayers;
      const layerScale = 1 - (1 - insetProgress) * (maxInset / this.frontRadius);
      
      const lightness = insetProgress;
      const r = baseR + Math.floor((lightR - baseR) * lightness);
      const g = baseG + Math.floor((lightG - baseG) * lightness);
      const b = baseB + Math.floor((lightB - baseB) * lightness);
      const color = `rgba(${r}, ${g}, ${b}, 0.05)`;
      
      ctx.beginPath();
      for (let i = 0; i < bodyPoints.length; i++) {
        const point = bodyPoints[i];
        const scaledX = point.x * layerScale;
        const scaledY = point.y * layerScale;
        if (i === 0) {
          ctx.moveTo(scaledX, scaledY);
        } else {
          ctx.lineTo(scaledX, scaledY);
        }
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    
    // Draw nucleus - positioned at the widest part of the body (around maxWidthT = 0.2 from front)
    const maxWidth = this.frontRadius * 0.5;
    const nucleusRadius = maxWidth * 0.75 * 0.65; // 35% smaller (75% * 65% = 48.75% of maxWidth)
    const maxWidthT = 0.2; // Where maximum width occurs
    const nucleusT = maxWidthT; // Position nucleus at widest point
    
    // Calculate nucleus position along the body
    const nucleusBaseX = frontMostX - nucleusT * this.bodyLength;
    
    // Apply swimming wave to nucleus position (same as body)
    const waveLength = 0.7;
    const wavePosition = nucleusT * Math.PI * 2 / waveLength;
    const wavePhase = this.swimmingWavePhase - wavePosition;
    const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5;
    const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
    
    const nucleusX = nucleusBaseX;
    const nucleusY = swimmingWave; // Centerline of body
    
    // Nucleus color (current darker color)
    const nucleusR = Math.max(0, this.fillR - 30);
    const nucleusG = Math.max(0, this.fillG - 30);
    const nucleusB = Math.max(0, this.fillB - 30);
    
    // Generate elongated blob-like nucleus shape with morphing (similar to stenta body)
    // Elongated: twice as long as wide, aligned with body direction
    const nucleusPoints: { x: number; y: number }[] = [];
    const nucleusShortRadius = nucleusRadius * 0.7; // Short axis (perpendicular to body) - 30% smaller
    const nucleusLongRadius = nucleusShortRadius * 2; // Long axis (along body direction) - twice as long as wide
    
    // Get body direction for alignment (in local coordinates, body extends along X axis)
    // The nucleus is already in local coordinate space, so forward is +X direction
    
    for (let i = 0; i < this.nucleusNumPoints; i++) {
      const angle = (i / this.nucleusNumPoints) * Math.PI * 2;
      
      // Use multiple sine waves with different frequencies and phases for organic morphing
      const wave1 = Math.sin(this.nucleusMorphPhase1 + angle * this.nucleusMorphFrequency1) * 0.5;
      const wave2 = Math.sin(this.nucleusMorphPhase2 + angle * this.nucleusMorphFrequency2) * 0.3;
      const wave3 = Math.sin(this.nucleusMorphPhase3 + angle * this.nucleusMorphFrequency3) * 0.2;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2 + wave3) * this.nucleusMorphAmplitude;
      
      // Create elliptical shape: elongated along X axis (body direction)
      // Use angle to determine position on ellipse
      const cosAngle = Math.cos(angle);
      const sinAngle = Math.sin(angle);
      
      // Calculate radius at this angle for ellipse
      // For ellipse: r(θ) = ab / sqrt((b*cos(θ))² + (a*sin(θ))²)
      // where a = long radius, b = short radius
      const a = nucleusLongRadius;
      const b = nucleusShortRadius;
      const ellipseRadius = (a * b) / Math.sqrt((b * cosAngle) ** 2 + (a * sinAngle) ** 2);
      
      // Apply morphing offset (scale by short radius for proportional morphing)
      const currentRadius = ellipseRadius + morphOffset * nucleusShortRadius;
      
      // Calculate position in local coordinates (elongated along X axis)
      const localX = nucleusX + cosAngle * currentRadius;
      const localY = nucleusY + sinAngle * currentRadius;
      
      nucleusPoints.push({ x: localX, y: localY });
    }
    
    // Draw nucleus blob shape with translucent background
    ctx.beginPath();
    for (let i = 0; i < nucleusPoints.length; i++) {
      const p1 = nucleusPoints[i];
      const p2 = nucleusPoints[(i + 1) % nucleusPoints.length];
      const p3 = nucleusPoints[(i + 2) % nucleusPoints.length];
      
      if (i === 0) {
        ctx.moveTo(p1.x, p1.y);
      }
      
      // Use quadratic curves for smooth organic shape (similar to zoa)
      const cpX = p2.x;
      const cpY = p2.y;
      ctx.quadraticCurveTo(cpX, cpY, (p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
    }
    ctx.closePath();
    
    const nucleusFillColor = `rgba(${nucleusR}, ${nucleusG}, ${nucleusB}, 0.2)`; // Translucent background
    ctx.fillStyle = nucleusFillColor;
    ctx.fill();
    
    // Draw nucleus border with current color (darker nucleus color)
    ctx.beginPath();
    for (let i = 0; i < nucleusPoints.length; i++) {
      const p1 = nucleusPoints[i];
      const p2 = nucleusPoints[(i + 1) % nucleusPoints.length];
      const p3 = nucleusPoints[(i + 2) % nucleusPoints.length];
      
      if (i === 0) {
        ctx.moveTo(p1.x, p1.y);
      }
      
      const cpX = p2.x;
      const cpY = p2.y;
      ctx.quadraticCurveTo(cpX, cpY, (p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
    }
    ctx.closePath();
    
    const nucleusBorderColor = `rgba(${nucleusR}, ${nucleusG}, ${nucleusB}, 0.8)`;
    ctx.strokeStyle = nucleusBorderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Draw border - one continuous shape
    ctx.beginPath();
    for (let i = 0; i < bodyPoints.length; i++) {
      const point = bodyPoints[i];
      if (i === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    }
    ctx.closePath();
    
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const borderColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    
    // Draw hair at the front point (before restore, so it's in the same coordinate space)
    // Calculate the exact tip centerline point where the head ends
    const tipPoint = this.calculateTipPoint();
    this.drawFrontHairs(ctx, tipPoint);
    
    ctx.restore();
    
    ctx.globalAlpha = savedAlpha;
  }

  /**
   * Calculate the exact tip centerline point where the head ends
   * Returns the point in local coordinates
   */
  private calculateTipPoint(): { x: number; y: number } {
    const frontMostX = this.bodyLength / 2;
    const t = 0; // Very front tip
    
    // Base position at tip
    const baseX = frontMostX - t * this.bodyLength;
    
    // Apply swimming wave - at t=0, this gives the tip position
    const waveLength = 0.7;
    const wavePosition = t * Math.PI * 2 / waveLength;
    const wavePhase = this.swimmingWavePhase - wavePosition;
    const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5;
    const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
    
    // At t=0, no turn bias or arc shift (only applies to back 75%)
    const swimmingX = baseX;
    const swimmingY = swimmingWave;
    
    return { x: swimmingX, y: swimmingY };
  }

  /**
   * Draw a single hair extending forward from the front point of the stenta
   * Called within the body's coordinate transformation, so frontPoint is in local coordinates
   */
  private drawFrontHairs(ctx: CanvasRenderingContext2D, frontPoint: { x: number; y: number }): void {
    // Use the same border color calculation as the body border
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const hairColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    
    ctx.strokeStyle = hairColor;
    ctx.lineWidth = 1.5; // Match the body border line width
    
    // Front point is already in local coordinates (rotated/translated space)
    // Offset forward to attach at the edge of the rounded tip, but 2px closer to body
    const tipRadius = 2.0; // Match the rounded tip radius
    const borderOffset = tipRadius + 0.75 - 2.0; // Tip radius + half line width - 2px to start closer
    const frontPointLocalX = frontPoint.x + borderOffset; // Start closer to body
    const frontPointLocalY = frontPoint.y;
    
    // Calculate hair end position
    let hairEndX: number;
    let hairEndY: number;
    
    // Check if pursuing or consuming prey (extend toward target)
    const targetCreature = this.consumingCreature || this.targetCreature;
    
    if (targetCreature) {
      // When pursuing or consuming, extend hair toward the creature
      // Transform tip to world coordinates
      const cos = Math.cos(this.smoothedMovementAngle);
      const sin = Math.sin(this.smoothedMovementAngle);
      const tipWorldX = this.x + frontPoint.x * cos - frontPoint.y * sin;
      const tipWorldY = this.y + frontPoint.x * sin + frontPoint.y * cos;
      
      // Calculate direction toward creature
      const dxToCreature = targetCreature.getX() - tipWorldX;
      const dyToCreature = targetCreature.getY() - tipWorldY;
      const distToCreature = Math.sqrt(dxToCreature * dxToCreature + dyToCreature * dyToCreature);
      
      // Calculate distance to creature's edge
      const distanceToEdge = distToCreature - targetCreature.getRadius();
      const strikeDistance = Stenta.BASE_HAIR_LENGTH * 2.5; // 2.5 hair lengths
      
      // Always extend hair when consuming, or if within 2.5 hair lengths when pursuing
      if (this.consumingCreature || (distanceToEdge <= strikeDistance && distanceToEdge > 0)) {
        // Extend hair toward creature
        const maxHairLength = Stenta.MAX_HAIR_LENGTH;
        let hairLength: number;
        
        if (this.consumingCreature) {
          // When consuming, ALWAYS extend to reach the creature center (no max limit)
          // This ensures continuous contact during consumption
          hairLength = distToCreature;
        } else {
          // When just pursuing, only extend if within strike distance
          // Cap at max hair length, but scale based on distance to edge
          hairLength = Math.min(maxHairLength, distanceToEdge + targetCreature.getRadius());
        }
        
        // Safety check for division by zero
        if (distToCreature > 0) {
          const dirX = dxToCreature / distToCreature;
          const dirY = dyToCreature / distToCreature;
          
          // Transform direction back to local coordinates
          const localDirX = dirX * cos + dirY * sin;
          const localDirY = -dirX * sin + dirY * cos;
          
          hairEndX = frontPointLocalX + localDirX * hairLength;
          hairEndY = frontPointLocalY + localDirY * hairLength;
        } else {
          // Fallback if distance is 0 (shouldn't happen, but safety)
          hairEndX = frontPointLocalX;
          hairEndY = frontPointLocalY;
        }
      } else {
        // Target exists but out of range - use normal hair extension
        const hairLength = Stenta.BASE_HAIR_LENGTH + (Stenta.MAX_HAIR_LENGTH - Stenta.BASE_HAIR_LENGTH) * this.hairExtension;
        
        const baseDirX = 1; // Forward direction in local coordinates (+X)
        const baseDirY = 0;
        
        // Add subtle wiggle animation (perpendicular to forward direction)
        const wiggleAmount = 1.2;
        const wiggleSpeed = 0.8;
        const wiggle = Math.sin(this.morphTime * wiggleSpeed) * wiggleAmount;
        const wigglePerpX = 0; // Perpendicular to forward direction (in local space, this is +Y)
        const wigglePerpY = 1;
        
        hairEndX = frontPointLocalX + baseDirX * hairLength + wigglePerpX * wiggle;
        hairEndY = frontPointLocalY + baseDirY * hairLength + wigglePerpY * wiggle;
      }
    } else {
      // Normal: extend forward with wiggle (no target creature)
      const hairLength = Stenta.BASE_HAIR_LENGTH + (Stenta.MAX_HAIR_LENGTH - Stenta.BASE_HAIR_LENGTH) * this.hairExtension;
      
      const baseDirX = 1; // Forward direction in local coordinates (+X)
      const baseDirY = 0;
      
      // Add subtle wiggle animation (perpendicular to forward direction)
      const wiggleAmount = 1.2;
      const wiggleSpeed = 0.8;
      const wiggle = Math.sin(this.morphTime * wiggleSpeed) * wiggleAmount;
      const wigglePerpX = 0; // Perpendicular to forward direction (in local space, this is +Y)
      const wigglePerpY = 1;
      
      hairEndX = frontPointLocalX + baseDirX * hairLength + wigglePerpX * wiggle;
      hairEndY = frontPointLocalY + baseDirY * hairLength + wigglePerpY * wiggle;
    }
    
    // Draw hair with slight curve
    ctx.beginPath();
    ctx.moveTo(frontPointLocalX, frontPointLocalY);
    
    // Add slight curve for organic feel
    const midX = (frontPointLocalX + hairEndX) / 2;
    const midY = (frontPointLocalY + hairEndY) / 2;
    
    const waveAmount = 1.0;
    const waveDirection = Math.sin(this.morphTime * 0.8);
    
    const dirX = hairEndX - frontPointLocalX;
    const dirY = hairEndY - frontPointLocalY;
    const dirLength = Math.sqrt(dirX * dirX + dirY * dirY);
    
    if (dirLength > 0) {
      const perpX = -dirY / dirLength;
      const perpY = dirX / dirLength;
      
      const controlX = midX + perpX * waveAmount * waveDirection;
      const controlY = midY + perpY * waveAmount * waveDirection;
      
      ctx.quadraticCurveTo(controlX, controlY, hairEndX, hairEndY);
    } else {
      ctx.lineTo(hairEndX, hairEndY);
    }
    
    ctx.stroke();
  }
}

