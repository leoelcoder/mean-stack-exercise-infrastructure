import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ecs  from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { SubnetSelection, Vpc } from "aws-cdk-lib/aws-ec2";
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import { WispokEcsTargetGroup } from './ecs-service-target-group';

export interface WispokEcsServiceAlbProps {
    readonly vpc: Vpc;
    readonly subnets: SubnetSelection;
    readonly service: ecs.FargateService;
    readonly domain: string;
    readonly public?: boolean;
    readonly certificateArn: string;
    readonly targetPort: number;
    readonly container_name: string
    readonly hostedzoneId: string;
    readonly hostedzoneName: string;
    readonly subdomain: string
    readonly healthCheckPath?:string;
}


export class WispokEcsServiceAlB extends Construct {

    readonly alb: elbv2.ApplicationLoadBalancer;
    readonly listenerHTTPS: elbv2.ApplicationListener;
    readonly targetGroup: elbv2.ApplicationTargetGroup;

    constructor(scope: Construct, id: string, props: WispokEcsServiceAlbProps){
        super(scope, id)
        
        this.alb = new elbv2.ApplicationLoadBalancer(this, 'LoadBalancer', {
            vpc: props.vpc,
            internetFacing: props.public,
            vpcSubnets: props.subnets
        });

        this.alb.addRedirect({
            sourceProtocol: elbv2.ApplicationProtocol.HTTP,
            sourcePort: 80,
            targetProtocol: elbv2.ApplicationProtocol.HTTPS,
            targetPort: 443
        });

        const certificate = acm.Certificate.fromCertificateArn(this, 'certificate', props.certificateArn);

        this.listenerHTTPS = this.alb.addListener('ListenerHTTPS', {
            protocol: elbv2.ApplicationProtocol.HTTPS,
            port:443,
            certificates: [certificate]
        });

        const wispokTargetGroup = new WispokEcsTargetGroup(this, 'TargetGroup', {
            vpc: props.vpc,
            service: props.service,
            containerName: props.container_name,
            containerPort: props.targetPort,
            healthCheckPath: props.healthCheckPath
        });

        this.targetGroup = wispokTargetGroup.targetGroup;

        this.listenerHTTPS.addTargetGroups('EcsListenerTG', {
            targetGroups: [this.targetGroup]
        });

        const zone = route53.HostedZone.fromHostedZoneAttributes(
            this, 'hostedzone', {
                hostedZoneId: props.hostedzoneId,
                zoneName: props.hostedzoneName
            }

        );

        new route53.ARecord(this, 'ZoneRecord', {
            recordName: `${props.subdomain}.${props.domain}`,
            target: route53.RecordTarget.fromAlias(
                new targets.LoadBalancerTarget(this.alb)
            ),
            zone: zone,
        });
    }
}